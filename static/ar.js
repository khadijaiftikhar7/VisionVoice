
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

    // Keeps an error on screen until the user acts.
    let detectionFailed = false;
    let lastVideo = null;
    let listKey = null;

    const detectionInterval = 300;

    const SEARCH_THRESHOLD = 0.35;

    // The second detector takes longer, so it rests for less.
    const secondDetectorInterval = 60;

    // The library and the model are served by VisionVoice itself, so
    // detection works without internet access.
    const { vendor, models } = document.currentScript.dataset;

    // "lite_mobilenet_v2" is the fastest detector and "mobilenet_v2" the
    // most accurate. This is the only line to change to switch.
    const MODEL_BASE = "lite_mobilenet_v2";

    // A model with no local copy comes from the library's own address,
    // which needs internet access.
    const LOCAL_MODELS = {
        "lite_mobilenet_v2": models + "ssdlite_mobilenet_v2/model.json"
    };

    // On the page only when Flask runs in debug mode.
    const detectionTiming =
        document.getElementById("detectionTiming");

    let modelFailed = false;

    // Requests from look() that the next detection will answer.
    let looks = [];

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    // ======================================
    // INITIALIZE OBJECT DETECTION
    // ======================================

    function loadScript(url) {

        return new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = url;

            script.onload = resolve;

            script.onerror = () =>
                reject(new Error(`${url} failed to load.`));

            document.head.appendChild(script);

        });

    }


    async function initializeObjectDetection() {

        console.log("Initializing VisionVoice AR...");

        try {

            // COCO-SSD needs TensorFlow.js to be there first.

            await loadScript(vendor + "tf.min.js");

            await loadScript(vendor + "coco-ssd.min.js");

            await tf.ready();

            console.log("Backend:", tf.getBackend());

            model = await cocoSsd.load({
                base: MODEL_BASE,
                modelUrl: LOCAL_MODELS[MODEL_BASE]
            });

            window.visionObjectModel = model;

            setText(arStatus, "Start camera to enable AR");

            console.log("VisionVoice AR engine ready.");

        } catch (error) {

            console.error("AR initialization error:", error);

            modelFailed = true;

            setText(
                arStatus,
                "Detection model unavailable. Refresh to retry.",
                true
            );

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


    // A camera that points at the user sees their right hand on the left.
    // The CSS mirrors the video to match, see #cameraVideo in demo.css.

    function isMirrored() {

        return document.documentElement.dataset.cameraFacing === "user";

    }


    // The camera gives a large picture for reading text. The model works on a
    // small one, so a small copy is made first and detection stays fast.

    const DETECTION_WIDTH = 640;

    const smallCanvas = document.createElement("canvas");

    async function detectSmall(video, threshold) {

        const scale = Math.min(1, DETECTION_WIDTH / video.videoWidth);

        if (scale === 1) {
            return model.detect(video, 15, threshold);
        }

        const width = Math.round(video.videoWidth * scale);
        const height = Math.round(video.videoHeight * scale);

        if (smallCanvas.width !== width || smallCanvas.height !== height) {
            smallCanvas.width = width;
            smallCanvas.height = height;
        }

        smallCanvas.getContext("2d").drawImage(video, 0, 0, width, height);

        const predictions = await model.detect(smallCanvas, 15, threshold);

        return predictions.map(prediction => ({
            ...prediction,
            bbox: prediction.bbox.map(value => value / scale)
        }));

    }


    // The second detector runs only while something is being searched for
    // that the first one does not know. They never run together.

    function usesSecondDetector() {

        return !!window.VisionFinder?.needsSecondDetector() &&
            window.VisionMoreObjects.isReady();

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

    function readOverlayStyle() {

        const style = getComputedStyle(document.documentElement);

        const color = name => style.getPropertyValue(name).trim();

        return {

            box: color("--overlay-box"),
            boxText: color("--overlay-box-text"),
            target: color("--overlay-target"),
            targetText: color("--overlay-target-text"),
            outline: color("--overlay-outline"),

            // The label follows the text size setting.
            fontSize: Math.max(16, parseFloat(style.fontSize) * 0.95),
            fontFamily: color("--font-body")

        };

    }


    // The nine zones, with the confirmed one outlined. Only drawn while
    // searching.

    function drawGrid(style, picture) {

        const cellWidth = picture.width / 3;
        const cellHeight = picture.height / 3;

        // A dark edge keeps the thin lines visible on bright video.

        [[style.outline, 3], [style.box, 1]].forEach(([color, line]) => {

            context.strokeStyle = color;
            context.lineWidth = line;

            context.beginPath();

            [1, 2].forEach(third => {

                const x = picture.x + cellWidth * third;
                const y = picture.y + cellHeight * third;

                context.moveTo(x, picture.y);
                context.lineTo(x, picture.y + picture.height);

                context.moveTo(picture.x, y);
                context.lineTo(picture.x + picture.width, y);

            });

            context.stroke();

        });

        const position = window.VisionFinder.getPosition();

        if (!position) {
            return;
        }

        const column =
            ["Left", "Centre", "Right"].indexOf(position.direction);

        const row =
            ["Upper", "Middle", "Lower"].indexOf(position.vertical);

        const inset = 4;

        const cell = [
            picture.x + cellWidth * column + inset,
            picture.y + cellHeight * row + inset,
            cellWidth - inset * 2,
            cellHeight - inset * 2
        ];

        [[style.outline, 8], [style.target, 4]].forEach(([color, line]) => {

            context.strokeStyle = color;
            context.lineWidth = line;
            context.strokeRect(...cell);

        });

    }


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

        const style = readOverlayStyle();

        const searching = !!window.VisionFinder?.getTarget();

        const isTarget = object =>
            searching && window.VisionFinder.matches(object);

        context.clearRect(0, 0, width, height);

        if (searching) {

            drawGrid(style, {
                x: offsetX,
                y: offsetY,
                width: video.videoWidth * scale,
                height: video.videoHeight * scale
            });

        }

        // Targets are drawn last so nothing covers them.

        [...objects]
            .sort((a, b) => isTarget(a) - isTarget(b))
            .forEach(object => {

                const target = isTarget(object);

                const [x, y, boxWidth, boxHeight] = object.bbox;

                const box = [
                    x * scale + offsetX,
                    y * scale + offsetY,
                    boxWidth * scale,
                    boxHeight * scale
                ];

                context.globalAlpha = searching && !target ? 0.20 : 1;

                // A dark outline keeps the box visible on bright video.

                const lineWidth = target ? 4 : 2;

                context.strokeStyle = style.outline;
                context.lineWidth = lineWidth + 4;
                context.strokeRect(...box);

                context.strokeStyle = target ? style.target : style.box;
                context.lineWidth = lineWidth;
                context.strokeRect(...box);

                // Label

                const label = `${object.name} ${object.confidence}%`;

                context.font =
                    `700 ${style.fontSize}px ${style.fontFamily}`;

                context.textBaseline = "middle";

                const labelHeight = style.fontSize * 1.6;

                const labelWidth =
                    context.measureText(label).width + style.fontSize;

                const labelX = Math.max(
                    0,
                    Math.min(box[0], width - labelWidth)
                );

                const labelY = Math.max(0, box[1] - labelHeight);

                context.fillStyle = style.outline;

                context.fillRect(
                    labelX - 2,
                    labelY - 2,
                    labelWidth + 4,
                    labelHeight + 4
                );

                context.fillStyle = target ? style.target : style.box;

                context.fillRect(
                    labelX,
                    labelY,
                    labelWidth,
                    labelHeight
                );

                context.fillStyle =
                    target ? style.targetText : style.boxText;

                context.fillText(
                    label,
                    labelX + style.fontSize / 2,
                    labelY + labelHeight / 2
                );

                context.globalAlpha = 1;

            });

        drawHand(style, layout);

    }


    // During hand guidance: a small square at the hand, and a line from it
    // to the object.

    function drawHand(style, { scale, offsetX, offsetY }) {

        const marker = window.VisionHand?.getMarker();

        if (!marker) {
            return;
        }

        const place = ({ x, y }) =>
            [x * scale + offsetX, y * scale + offsetY];

        const [handX, handY] = place(marker.hand);

        const size = 16;

        [[style.outline, 8, size + 6], [style.target, 4, size]]
            .forEach(([color, line, square]) => {

                context.strokeStyle = color;
                context.fillStyle = color;
                context.lineWidth = line;

                context.beginPath();
                context.moveTo(handX, handY);
                context.lineTo(...place(marker.target));
                context.stroke();

                context.fillRect(
                    handX - square / 2, handY - square / 2, square, square
                );

            });

    }


    // Keep the boxes in place between detections when the window,
    // theme or text size changes.

    function redraw() {

        if (arEnabled && currentVideo?.isConnected) {
            drawDetections(latestObjects, currentVideo);
        }

    }

    new ResizeObserver(redraw).observe(cameraPreview);

    new MutationObserver(redraw).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme", "data-text-size"]
    });

    // The boxes on screen are now on the wrong side. The next detection
    // draws them again.

    document.addEventListener("visionvoice:camera-facing", () => {

        latestObjects = [];

        redraw();

    });


    // ======================================
    // UPDATE DETECTED OBJECT LIST
    // ======================================

    function updateObjectList(objects) {

        // Rebuild only when the contents changed.

        const key = JSON.stringify([
            arEnabled,
            objects.map(object => [
                object.label,
                object.position,
                object.confidence
            ])
        ]);

        if (key === listKey) {
            return;
        }

        listKey = key;

        const count = objects.length;

        setText(
            objectCount,
            `${count} ${count === 1 ? "object" : "objects"}`
        );

        if (count === 0) {

            const empty = document.createElement("p");

            empty.className = "note";

            empty.textContent = arEnabled
                ? "No recognizable objects detected."
                : "Enable AR to detect objects.";

            detectedObjects.replaceChildren(empty);

            return;

        }

        const list = document.createElement("ul");

        list.className = "object-list";

        objects.forEach(object => {

            const row = document.createElement("li");

            row.className = "detected-object";

            const name = document.createElement("span");

            name.className = "object-name";
            name.textContent = object.name;

            const direction = document.createElement("span");

            direction.className = "object-direction";
            direction.textContent = object.position;

            const confidence = document.createElement("span");

            confidence.className = "object-confidence";
            confidence.textContent = `${object.confidence}%`;

            // Spaces keep the words apart for screen readers.

            row.append(name, " ", direction, " ", confidence);

            list.appendChild(row);

        });

        detectedObjects.replaceChildren(list);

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

        detectionFailed = false;

        arEnabled = true;

        session++;

        arToggleText.textContent = "Disable AR";

        setText(arStatus, "Live detection active");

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

        showIdleStatus(getCameraVideo());

    }


    function showIdleStatus(video) {

        // Without a model the loading or error message stays.

        if (!model || detectionFailed) {
            return;
        }

        setText(
            arStatus,
            video ? "AR inactive" : "Start camera to enable AR"
        );

    }


    // ======================================
    // DETECTION SPEED (DEVELOPMENT ONLY)
    // ======================================

    const TIMING_SAMPLES = 20;

    let timings = [];
    let timedDetector = "";


    // The first detections are slow while the model warms up. They drop
    // out of the average after 20 more.

    function recordTiming(startedAt, second) {

        if (!detectionTiming) {
            return;
        }

        const name = second
            ? `D-FINE on ${window.VisionMoreObjects.getDevice()}`
            : `${MODEL_BASE} on ${tf.getBackend()}`;

        if (name !== timedDetector) {
            timedDetector = name;
            timings = [];
        }

        const now = performance.now();

        timings.push({ duration: now - startedAt, at: now });

        timings = timings.slice(-TIMING_SAMPLES);

        const average = timings.reduce(
            (total, timing) => total + timing.duration, 0
        ) / timings.length;

        const span = now - timings[0].at;

        const rate = span ? (timings.length - 1) * 1000 / span : 0;

        setText(
            detectionTiming,
            `Development only. ${name}: ` +
            `${Math.round(average)} ms per detection ` +
            `(average of ${timings.length}), ` +
            `${rate.toFixed(1)} results a second.`
        );

    }


    // ======================================
    // REAL-TIME DETECTION LOOP
    // ======================================

    async function detectionLoop() {

        // Only requests made before this detection starts, so nobody gets
        // an answer from an older picture.

        const answering = looks;

        looks = [];

        const answer = result =>
            answering.forEach(resolve => resolve(result));

        const live = arEnabled;

        let pause = detectionInterval;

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

            // Starting or stopping the camera clears an old error.

            if (video !== lastVideo) {

                lastVideo = video;

                detectionFailed = false;

            }

            if (!arEnabled) {
                showIdleStatus(video);
            }

            if (!model || !video || (!arEnabled && !answering.length)) {
                return;
            }

            const activeSession = session;

            const startedAt = performance.now();

            // Run local object detection, with one detector or the other

            const second = usesSecondDetector();

            if (second) {
                pause = secondDetectorInterval;
            }

            // A lower bar for what is being looked for, which the small
            // model is rarely sure about.

            const searching = !!window.VisionFinder?.getSearch();

            const threshold = second
                ? window.VisionMoreObjects.threshold
                : searching ? SEARCH_THRESHOLD
                    : window.VisionSpatial.confidenceThreshold;

            const predictions = second
                ? await window.VisionMoreObjects.detect(video)
                : await detectSmall(video, threshold);

            // Ignore stale results if the camera was stopped
            if (getCameraVideo() !== video) {
                return;
            }

            // Apply our custom spatial awareness algorithm
            const objects =
                window.VisionSpatial.processDetections(
                    predictions,
                    video.videoWidth,
                    video.videoHeight,
                    { mirrored: isMirrored(), threshold }
                ).filter(object =>
                    second || !searching ||
                    window.VisionFinder.matches(object) ||
                    object.confidence >=
                        window.VisionSpatial.confidenceThreshold * 100
                );

            answer({
                objects,
                width: video.videoWidth,
                height: video.videoHeight
            });

            // Nothing is shown unless AR was on the whole time
            if (!arEnabled || activeSession !== session) {
                return;
            }

            recordTiming(startedAt, second);

            latestObjects = objects;

            updateObjectList(latestObjects);

            // The finder goes first, so the zone it confirms is drawn
            // with the detection that confirmed it.

            document.dispatchEvent(
                new CustomEvent("visionvoice:detections", {
                    detail: {
                        objects: latestObjects,
                        width: video.videoWidth,
                        height: video.videoHeight
                    }
                })
            );

            redraw();

            // One model after the other, so they never overlap. The rest
            // is short, because a moving hand needs quick answers.

            if (window.VisionHand?.isActive()) {

                await window.VisionHand.step(video, second);

                pause = secondDetectorInterval;

            }

        } catch (error) {

            console.error("AR detection error:", error);

            // A failed look is not a failure of AR.

            if (!live && !arEnabled) {
                return;
            }

            detectionFailed = true;

            stopAR();

            setText(arStatus, "Detection failed. Retry AR.", true);

        } finally {

            // Does nothing if they have been answered already.
            answer(null);

            // Schedule the next detection after the current one
            // finishes to avoid overlapping model predictions.
            setTimeout(detectionLoop, pause);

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


    // ======================================
    // TURN ON THE CAMERA AND AR TOGETHER
    // ======================================

    // Used by voice commands and the Find button. Says why if it fails.
    // isCancelled lets the caller give up while this is still waiting.

    async function ensureAR(isCancelled = () => false) {

        if (!window.VisionApp.isCameraActive()) {

            const success = await window.VisionApp.startCamera();

            if (!success) {
                return false;
            }

        }

        const deadline = Date.now() + 30000;

        // Wait until both camera and model are ready

        while (!isCancelled()) {

            if (!arEnabled) {
                startAR();
            }

            if (arEnabled) {
                return true;
            }

            if (!window.VisionApp.isCameraActive()) {
                return false;
            }

            if (modelFailed) {

                speak(
                    "Object detection could not load. " +
                    "Refresh the page to try again."
                );

                return false;

            }

            if (Date.now() > deadline) {

                speak(
                    "Object detection is still loading. " +
                    "Please try again in a moment."
                );

                return false;

            }

            await sleep(250);

        }

        return false;

    }


    // Detects once and shows nothing, whether AR is on or off. The normal
    // loop does the work, so two detections never overlap. Resolves to
    // { objects, width, height }, or null without a model or a picture.

    function look() {

        return new Promise(resolve => looks.push(resolve));

    }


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

        stop: stopAR,

        redraw,

        ensure: ensureAR,

        look

    };


    // INITIALIZE
    // Waiting for the page keeps 20 MB of downloads out of its way.

    if (document.readyState === "complete") {
        initializeObjectDetection();
    } else {
        window.addEventListener("load", initializeObjectDetection);
    }

    detectionLoop();

})();
