
/* ==========================================
   VISIONVOICE — SMART OBJECT FINDER
========================================== */

(() => {

    const targetObject =
        document.getElementById("targetObject");

    const findObjectBtn =
        document.getElementById("findObjectBtn");

    const findObjectLabel =
        document.getElementById("findObjectLabel");

    const cancelFindBtn =
        document.getElementById("cancelFindBtn");

    const finderStatus =
        document.getElementById("finderStatus");

    const directionGuide =
        document.getElementById("directionGuide");

    let activeTarget = null;
    let stableDirection = null;
    let candidateDirection = null;

    let consecutiveFrames = 0;
    let missingFrames = 0;

    let lastAnnouncement = "";
    let lastAnnouncementTime = 0;

    // Set once a found object leaves the view, until that is spoken.
    let lossPending = false;

    // Set while a search waits for the camera and AR.
    let pendingSearch = null;

    const REQUIRED_FRAMES = 3;
    const ANNOUNCEMENT_DELAY = 4000;


    // ======================================
    // VOICE COMMAND ALIASES
    // ======================================

    const objectAliases = {

        "bottle": "bottle",
        "water bottle": "bottle",

        "phone": "cell phone",
        "mobile": "cell phone",
        "mobile phone": "cell phone",
        "cell phone": "cell phone",

        "chair": "chair",

        "laptop": "laptop",

        "cup": "cup",
        "mug": "cup",

        "book": "book",

        "bag": "backpack",
        "backpack": "backpack",

        "keyboard": "keyboard",

        "remote": "remote",
        "remote control": "remote",

        "person": "person"

    };


    // "cell phone" is the detector's name. People say "phone".

    function displayName(target) {

        return target === "cell phone" ? "phone" : target;

    }


    function resolveTarget(objectName) {

        const name = String(objectName).toLowerCase().trim();

        return Object.hasOwn(objectAliases, name)
            ? objectAliases[name]
            : null;

    }


    function supportedNames() {

        const names = [
            ...new Set(Object.values(objectAliases))
        ].map(displayName);

        return names.slice(0, -1).join(", ") + " or " + names.at(-1);

    }


    // ======================================
    // SPOKEN FEEDBACK
    // ======================================

    function speechBusy() {

        return window.speechSynthesis?.speaking ||
            (typeof isSpeaking !== "undefined" && isSpeaking);

    }


    function announce(message) {

        if (typeof speak === "function") {
            speak(message);
        }

    }


    // ======================================
    // UPDATE DIRECTION INDICATOR
    // ======================================

    function updateDirection(direction) {

        directionGuide.querySelectorAll("span")
            .forEach(element => {

                element.classList.toggle(
                    "active",
                    element.dataset.direction === direction
                );

            });

    }


    // ======================================
    // START OBJECT SEARCH
    // ======================================

    // Turns on the camera and AR if they are off. Returns false if that
    // failed or the search was cancelled meanwhile.

    async function prepareCamera(target) {

        const search = {

            // Cancelling the search turns off a camera it turned on.
            startedCamera:
                pendingSearch?.startedCamera ||
                !window.VisionApp.isCameraActive()

        };

        pendingSearch = search;

        const message =
            `Getting the camera ready to find the ${displayName(target)}.`;

        setText(finderStatus, message);

        cancelFindBtn.hidden = false;

        // Usually ready at once. Speak only if there is a wait.

        const waiting = setTimeout(() => {

            if (pendingSearch === search) {
                announce(message);
            }

        }, 1200);

        const ready = await window.VisionAR.ensure(
            () => pendingSearch !== search
        );

        clearTimeout(waiting);

        // Cancelled, or replaced by a newer search.

        if (pendingSearch !== search) {
            return false;
        }

        pendingSearch = null;

        if (!ready) {

            hideCancelButton();

            setText(
                finderStatus,
                window.VisionApp.isCameraActive()
                    ? "Object detection is not ready. Please try again."
                    : "The camera is needed to find an object."
            );

        }

        return ready;

    }


    async function startSearch(objectName) {

        const target = resolveTarget(objectName);

        if (!target) {

            const message =
                `I cannot find ${objectName}. ` +
                `I can look for a ${supportedNames()}.`;

            setText(finderStatus, message);

            announce(message);

            return;

        }

        targetObject.value = target;

        if (
            !window.VisionAR.isActive() &&
            !await prepareCamera(target)
        ) {
            return;
        }

        // This search replaces any that is still waiting.

        pendingSearch = null;

        activeTarget = target;

        stableDirection = null;
        candidateDirection = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        lossPending = false;

        updateDirection(null);

        setText(
            finderStatus,
            `Searching for ${displayName(target)}.`
        );

        cancelFindBtn.hidden = false;

        setText(findObjectLabel, "Search again");

        announce(
            `Searching for ${displayName(target)}. Slowly move your camera.`
        );

    }


    // ======================================
    // CANCEL OBJECT SEARCH
    // ======================================

    function hideCancelButton() {

        // Do not leave keyboard focus on a hidden button.

        if (document.activeElement === cancelFindBtn) {
            findObjectBtn.focus();
        }

        cancelFindBtn.hidden = true;

    }


    function stopSearch(withSpeech = true) {

        const startedCamera = pendingSearch?.startedCamera;

        pendingSearch = null;

        activeTarget = null;

        if (startedCamera) {
            window.VisionApp.stopCamera();
        }

        stableDirection = null;
        candidateDirection = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        lossPending = false;

        updateDirection(null);

        setText(
            finderStatus,
            "Search stopped. Select an object to begin."
        );

        hideCancelButton();

        setText(findObjectLabel, "Find");

        if (withSpeech) {
            announce("Object search stopped.");
        }

    }


    // ======================================
    // PROCESS LIVE DETECTIONS
    // ======================================

    // The finder and the overlay share this, so a highlighted box and the
    // status always agree. VisionSpatial has already removed anything
    // below its confidence threshold.

    function isMatch(object) {

        return object.label === activeTarget;

    }


    function processObjects(objects) {

        if (!activeTarget) {
            return;
        }

        // Filter objects matching the user's request.

        const matches = objects.filter(isMatch);

        // No matching object detected.

        if (!matches.length) {

            missingFrames++;

            consecutiveFrames = 0;
            candidateDirection = null;

            if (missingFrames >= REQUIRED_FRAMES) {

                const name = displayName(activeTarget);

                const lostMessage =
                    `Lost sight of the ${name}. Move the camera slowly.`;

                if (stableDirection) {

                    lossPending = true;

                    setText(finderStatus, lostMessage);

                } else if (finderStatus.textContent !== lostMessage) {

                    setText(
                        finderStatus,
                        `Searching for ${name}. Not visible yet.`
                    );

                }

                stableDirection = null;
                lastAnnouncement = "";

                updateDirection(null);

                // Wait for other speech to finish, then say it once.

                if (lossPending && !speechBusy()) {

                    lossPending = false;

                    announce(lostMessage);

                }

            }

            return;

        }

        missingFrames = 0;

        // Choose the highest-confidence matching object.

        matches.sort(
            (a, b) => b.confidence - a.confidence
        );

        const selectedObject = matches[0];

        const direction = selectedObject.direction;


        // Require several consecutive detections
        // before accepting a direction.

        if (candidateDirection === direction) {

            consecutiveFrames++;

        } else {

            candidateDirection = direction;
            consecutiveFrames = 1;

        }

        if (consecutiveFrames < REQUIRED_FRAMES) {
            return;
        }

        stableDirection = direction;

        lossPending = false;

        updateDirection(stableDirection);

        const location = direction === "Centre"

            ? "in the centre"

            : `on the ${direction.toLowerCase()}`;

        const name = displayName(activeTarget);

        const message =
            `${name[0].toUpperCase()}${name.slice(1)} ` +
            `detected ${location} of the camera view.`;

        setText(finderStatus, message);


        // Prevent repeated or overlapping announcements.

        const now = Date.now();

        if (

            message !== lastAnnouncement &&

            now - lastAnnouncementTime >= ANNOUNCEMENT_DELAY &&

            !speechBusy()

        ) {

            lastAnnouncement = message;
            lastAnnouncementTime = now;

            announce(message);

        }

    }


    // ======================================
    // BUTTON EVENTS
    // ======================================

    findObjectBtn.addEventListener("click", () => {

        startSearch(targetObject.value);

    });

    cancelFindBtn.addEventListener("click", () => {

        stopSearch();

    });


    // ======================================
    // RECEIVE LIVE AR DETECTIONS
    // ======================================

    document.addEventListener(
        "visionvoice:detections",
        event => processObjects(event.detail.objects)
    );

    document.addEventListener(
        "visionvoice:ar-stopped",
        () => {

            if (activeTarget) {
                stopSearch(false);
            }

        }
    );


    // ======================================
    // PUBLIC INTERFACE
    // ======================================

    window.VisionFinder = {

        start: startSearch,

        stop: stopSearch,

        getTarget() {
            return activeTarget;
        },

        matches: isMatch

    };

})();
