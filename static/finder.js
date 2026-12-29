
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

    // The object being looked for: { name, labels }.
    let activeTarget = null;

    // The confirmed zone and the one waiting to be confirmed, each as
    // { direction, vertical }.
    let stablePosition = null;
    let candidatePosition = null;

    // Where the followed object was last seen.
    let lastSeen = null;

    let consecutiveFrames = 0;
    let missingFrames = 0;

    let lastAnnouncement = "";
    let lastAnnouncementTime = 0;

    // Set once a found object leaves the view, until that is spoken.
    let lossPending = false;

    // What the object is next to. Said once, the first time it is found.
    let settleRelation = null;

    // How far away it is, roughly.
    let distance = null;

    let foundOnce = false;

    // Set while a search waits for the camera and AR.
    let pendingSearch = null;

    const REQUIRED_FRAMES = 3;
    const ANNOUNCEMENT_DELAY = 4000;


    // ======================================
    // OBJECT LIST
    // ======================================

    // "Find my bag" looks for more than one type. Pressing Search again
    // repeats the same words, until the text box is changed.
    let lastSpokenName = null;


    targetObject.addEventListener("change", () => {

        lastSpokenName = null;

    });


    // ======================================
    // SPOKEN FEEDBACK
    // ======================================

    function speechBusy() {

        return window.VisionVoice.isBusy();

    }


    function announce(message) {

        if (typeof speak === "function") {
            speak(message);
        }

    }


    // ======================================
    // GUIDANCE: VOICE, BEACON OR BOTH
    // ======================================

    // "Beacon only" still speaks the start and end of a search. "Voice
    // only" never makes a beacon sound.

    function usesVoice() {

        return document.documentElement.dataset.guidance !== "beacon";

    }


    // Hand guidance uses the speech and the beacon for itself.

    function isSteeringHand() {

        return window.VisionHand.isSteering();

    }


    function usesBeacon() {

        return document.documentElement.dataset.guidance !== "voice";

    }


    function updateBeacon() {

        if (activeTarget && usesBeacon()) {
            window.VisionBeacon.start();
        } else {
            window.VisionBeacon.stop();
        }

    }


    document.addEventListener("visionvoice:guidance", updateBeacon);


    // Said with the first search that uses the beacon, once per browser.

    const HEADPHONES_KEY = "visionvoice-headphones-tip";

    let headphonesTipSaid = false;

    function headphonesTip() {

        if (!usesBeacon() || headphonesTipSaid) {
            return "";
        }

        headphonesTipSaid = true;

        try {

            if (localStorage.getItem(HEADPHONES_KEY)) {
                return "";
            }

            localStorage.setItem(HEADPHONES_KEY, "said");

        } catch {

            // Without storage it is said once per visit.

        }

        return " Headphones help you hear left and right.";

    }


    // ======================================
    // UPDATE DIRECTION INDICATOR
    // ======================================

    // Three columns, as before. The active one shows the full position,
    // such as "Lower left".

    function updateDirection(position) {

        directionGuide.querySelectorAll("span")
            .forEach(element => {

                const { direction } = element.dataset;

                const active = direction === position?.direction;

                element.classList.toggle("active", active);

                element.classList.toggle(
                    "phrase",
                    active && position.vertical !== "Middle"
                );

                setText(
                    element,
                    active ? capitalize(describe(position)) : direction
                );

            });

        window.VisionAR.redraw();

    }


    function describe({ direction, vertical }) {

        return window.VisionSpatial.describePosition(direction, vertical);

    }


    function capitalize(text) {

        return text[0].toUpperCase() + text.slice(1);

    }


    function isSamePosition(a, b) {

        return a?.direction === b?.direction &&
            a?.vertical === b?.vertical;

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

        const loading = needsLoading(target);

        const message = loading
            ? "Loading more objects. This takes a few seconds the first time."
            : `Getting the camera ready to find the ${target.name}.`;

        setText(finderStatus, message);

        cancelFindBtn.hidden = false;

        // Usually ready at once. Speak only if there is a wait.

        const waiting = setTimeout(() => {

            if (pendingSearch === search) {
                announce(message);
            }

        }, loading ? 0 : 1200);

        const cameraReady = await window.VisionAR.ensure(
            () => pendingSearch !== search
        );

        const ready = cameraReady && (
            !loading || await window.VisionMoreObjects.load()
        );

        clearTimeout(waiting);

        // Cancelled, or replaced by a newer search.

        if (pendingSearch !== search) {
            return false;
        }

        pendingSearch = null;

        if (cameraReady && !ready) {

            hideCancelButton();

            const failed =
                `I can't look for the ${target.name} now, because the extra ` +
                "objects did not load. A bottle, phone or chair still works.";

            setText(finderStatus, failed);

            announce(failed);

        } else if (!ready) {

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


    // The second detector is loaded the first time it is needed.

    function needsLoading(target) {

        return window.VisionObjects.needsSecond(target.labels) &&
            !window.VisionMoreObjects.isReady();

    }


    async function startSearch(objectName) {

        // The user's own thing comes before any object of the same kind.

        if (window.VisionMine?.has(objectName)) {

            if (activeTarget || pendingSearch) {
                stopSearch(false);
            }

            window.VisionLocate.dismiss();

            window.VisionMine.find(objectName);

            return;

        }

        window.VisionMine?.forgetSearch();

        const target = window.VisionObjects.resolve(objectName);

        if (!target) {

            if (activeTarget || pendingSearch) {
                stopSearch(false);
            }

            // Gemini may know it. That needs the user's permission.

            window.VisionLocate.offer(objectName);

            return;

        }

        window.VisionApp.stopTasks();

        window.VisionLocate.dismiss();

        window.VisionPicker.setName(
            window.VisionObjects.displayName(target.labels[0])
        );

        lastSpokenName = objectName;

        const isReady =
            window.VisionAR.isActive() &&
            !needsLoading(target);

        if (!isReady && !await prepareCamera(target)) {
            return;
        }

        // This search replaces any that is still waiting.

        pendingSearch = null;

        activeTarget = target;

        stablePosition = null;
        candidatePosition = null;
        lastSeen = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        lossPending = false;

        settleRelation = window.VisionRelations.createSteady();
        distance = window.VisionDistance.createTracker();
        foundOnce = false;

        updateDirection(null);

        setText(
            finderStatus,
            `Searching for ${target.name}.`
        );

        // Where it was before helps only if it is not in view now.

        const visible = window.VisionAR.getObjects().some(isMatch);

        const lastSeenText = visible
            ? ""
            : window.VisionMemory.describeForSearch(target);

        window.VisionMemory.showForSearch(visible ? null : target);

        cancelFindBtn.hidden = false;

        setText(findObjectLabel, "Search again");

        announce(
            `Searching for ${target.name}.${lastSeenText} ` +
            "Slowly move your camera." +
            headphonesTip()
        );

        updateBeacon();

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

        stablePosition = null;
        candidatePosition = null;
        lastSeen = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        lastAnnouncement = "";
        lastAnnouncementTime = 0;

        lossPending = false;

        window.VisionMemory.showForSearch(null);

        window.VisionHand.dismiss();

        updateBeacon();

        updateDirection(null);

        window.VisionHand.updateButton();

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

        return !!activeTarget &&
            activeTarget.labels.includes(object.label);

    }


    // With two bottles in view, keep following the same one. Before that,
    // take the one the detector is most sure about.

    function chooseMatch(matches) {

        const distance = object => Math.hypot(
            object.offsetX - lastSeen.offsetX,
            object.offsetY - lastSeen.offsetY
        );

        return matches.reduce((best, object) => {

            const better = lastSeen
                ? distance(object) < distance(best)
                : object.confidence > best.confidence;

            return better ? object : best;

        });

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
            candidatePosition = null;

            if (missingFrames >= REQUIRED_FRAMES) {

                if (!isSteeringHand()) {
                    window.VisionBeacon.lost();
                }

                const name = activeTarget.name;

                const lostMessage =
                    `Lost sight of the ${name}. Move the camera slowly.`;

                if (stablePosition) {

                    lossPending = true;

                    setText(finderStatus, lostMessage);

                } else if (finderStatus.textContent !== lostMessage) {

                    setText(
                        finderStatus,
                        `Searching for ${name}. Not visible yet.`
                    );

                }

                stablePosition = null;
                lastSeen = null;
                lastAnnouncement = "";

                updateDirection(null);

                // Wait for other speech to finish, then say it once.

                if (
                    lossPending &&
                    !speechBusy() &&
                    !window.VisionBeacon.isExamplePlaying()
                ) {

                    lossPending = false;

                    // In "Beacon only" the falling tone says this.

                    if (usesVoice() && !isSteeringHand()) {
                        announce(lostMessage);
                    }

                }

            }

            return;

        }

        missingFrames = 0;

        const selectedObject = lastSeen = chooseMatch(matches);

        // The beacon follows every detection. The words wait for three.

        if (!isSteeringHand()) {
            window.VisionBeacon.update(selectedObject);
        }

        const range = distance.add(
            window.VisionDistance.estimateNow(selectedObject)
        );

        const relation = settleRelation(
            window.VisionRelations.describeRelation(selectedObject, objects)
        );

        // Near an edge, stay in the confirmed zone until the object has
        // clearly left it.

        const position = {

            direction: window.VisionSpatial.settleZone(
                selectedObject.offsetX,
                stablePosition?.direction,
                selectedObject.direction
            ),

            vertical: window.VisionSpatial.settleZone(
                selectedObject.offsetY,
                stablePosition?.vertical,
                selectedObject.vertical
            )

        };


        // Require several consecutive detections
        // before accepting a position.

        if (isSamePosition(candidatePosition, position)) {

            consecutiveFrames++;

        } else {

            candidatePosition = position;
            consecutiveFrames = 1;

        }

        if (consecutiveFrames < REQUIRED_FRAMES) {
            return;
        }

        lossPending = false;

        window.VisionMemory.showForSearch(null);

        if (!isSamePosition(stablePosition, position)) {

            stablePosition = position;

            updateDirection(position);

        }

        const reach = range
            ? `, ${window.VisionDistance.describeBand(range.band)}`
            : "";

        const message =
            `${capitalize(activeTarget.name)}, ${describe(position)}${reach}.`;

        // "Right of the laptop." It stays on the page, but is said once.

        const landmark = relation ? ` ${capitalize(relation.text)}.` : "";

        setText(finderStatus, message + landmark);


        // Prevent repeated or overlapping announcements.

        const now = Date.now();

        if (

            usesVoice() &&

            !isSteeringHand() &&

            !window.VisionBeacon.isExamplePlaying() &&

            message !== lastAnnouncement &&

            now - lastAnnouncementTime >= ANNOUNCEMENT_DELAY &&

            !speechBusy()

        ) {

            lastAnnouncement = message;
            lastAnnouncementTime = now;

            announce(foundOnce ? message : message + landmark);

            foundOnce = true;

        }

    }


    // ======================================
    // BUTTON EVENTS
    // ======================================

    findObjectBtn.addEventListener("click", () => {

        startSearch(lastSpokenName ?? window.VisionPicker.getName());

    });

    cancelFindBtn.addEventListener("click", () => {

        // A look-up by Gemini borrows this button.

        if (window.VisionLocate.isBusy()) {
            window.VisionLocate.cancel();
        } else {
            stopSearch();
        }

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
            return activeTarget?.labels[0] ?? null;
        },

        // The whole search, as { name, labels }, or null.

        getSearch() {
            return activeTarget;
        },

        // The followed object in the latest result, or null if it was not
        // in it.

        getObject() {
            return activeTarget && !missingFrames ? lastSeen : null;
        },

        matches: isMatch,

        // True during a search for something the first detector does not
        // know.

        needsSecondDetector() {
            return !!activeTarget &&
                window.VisionObjects.needsSecond(activeTarget.labels);
        },

        // The confirmed zone, or null. The overlay outlines it.

        getPosition() {
            return stablePosition;
        }

    };

})();
