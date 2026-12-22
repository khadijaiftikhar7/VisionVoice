
/* ==========================================
   VISIONVOICE — SMART OBJECT FINDER
========================================== */

(() => {

    const targetObject =
        document.getElementById("targetObject");

    const findObjectBtn =
        document.getElementById("findObjectBtn");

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


    // ======================================
    // SPOKEN FEEDBACK
    // ======================================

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

    function startSearch(objectName) {

        const normalized = objectName
            .toLowerCase()
            .trim();

        const target = objectAliases[normalized];

        if (!target) {

            finderStatus.textContent =
                "This object is not supported by the finder.";

            announce(
                "That object is not supported by the finder."
            );

            return;

        }

        if (!window.VisionAR?.isActive()) {

            finderStatus.textContent =
                "Start your camera and enable AR first.";

            announce(
                "Please start your camera and enable AR first."
            );

            return;

        }

        activeTarget = target;

        targetObject.value = target;

        stableDirection = null;
        candidateDirection = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        updateDirection(null);

        finderStatus.textContent =
            `Searching for ${target}...`;

        cancelFindBtn.hidden = false;

        findObjectBtn.textContent = "Search Again";

        announce(
            `Searching for ${target}. Slowly move your camera.`
        );

    }


    // ======================================
    // CANCEL OBJECT SEARCH
    // ======================================

    function stopSearch(withSpeech = true) {

        activeTarget = null;

        stableDirection = null;
        candidateDirection = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        updateDirection(null);

        finderStatus.textContent =
            "Search stopped. Select an object to begin.";

        cancelFindBtn.hidden = true;

        findObjectBtn.textContent = "Find Object";

        if (withSpeech) {
            announce("Object search stopped.");
        }

    }


    // ======================================
    // PROCESS LIVE DETECTIONS
    // ======================================

    function processObjects(objects) {

        if (!activeTarget) {
            return;
        }

        // Filter objects matching the user's request.

        const matches = objects.filter(object =>

            object.label === activeTarget &&
            object.confidence >= 65

        );

        // No matching object detected.

        if (!matches.length) {

            missingFrames++;

            consecutiveFrames = 0;
            candidateDirection = null;

            if (missingFrames >= REQUIRED_FRAMES) {

                stableDirection = null;
                lastAnnouncement = "";

                updateDirection(null);

                finderStatus.textContent =
                    `Searching for ${activeTarget}. Not visible yet.`;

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

        updateDirection(stableDirection);

        const location = direction === "Centre"

            ? "in the centre"

            : `on the ${direction.toLowerCase()}`;

        const message =
            `${activeTarget} detected ${location} of the camera view.`;

        finderStatus.textContent = message;


        // Prevent repeated or overlapping announcements.

        const now = Date.now();

        const speechBusy =
            window.speechSynthesis?.speaking ||
            (typeof isSpeaking !== "undefined" && isSpeaking);

        if (

            message !== lastAnnouncement &&

            now - lastAnnouncementTime >= ANNOUNCEMENT_DELAY &&

            !speechBusy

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

        matches(object) {

            return object.label === activeTarget;

        }

    };

})();
