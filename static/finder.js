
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

    // Says where to go. One for each search.
    let guide = null;

    // Ends the online look when the search ends.
    let watcher = null;

    // When each of the two last saw the object.
    let localSeenAt = 0;
    let remoteSeenAt = 0;

    // The online look takes a while, so what it saw counts for longer.
    const REMOTE_HOLD = 3500;

    // A search ends by itself: once they have had it straight ahead for a
    // while, or when it has not been seen for a long time.
    const ARRIVED = 8000;
    const GIVE_UP = 45000;

    let lastSightingAt = 0;
    let aheadSince = null;

    // What the object is next to. Said once, the first time it is found.
    let settleRelation = null;

    // How far away it is, roughly.
    let distance = null;

    let foundOnce = false;

    // Set while a search waits for the camera and AR.
    let pendingSearch = null;

    const REQUIRED_FRAMES = 2;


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


    const getFacing = () => document.documentElement.dataset.cameraFacing;


    // Another task, or a question, is talking to the user.

    function somethingElse() {

        return !!window.VisionApp.getActiveTask?.() ||
            window.VisionApp.isAnalyzing() ||
            window.VisionLocate.isBusy();

    }


    function canSayDirections() {

        return usesVoice() &&
            !isSteeringHand() &&
            !window.VisionBeacon.isExamplePlaying() &&
            !somethingElse();

    }


    function mayLookOnline() {

        return navigator.onLine &&
            document.documentElement.dataset.askGemini !== "never";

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


    async function startSearch(objectName, options = {}) {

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

        let target = window.VisionObjects.resolve(objectName);

        const spokenName = String(objectName ?? "").toLowerCase().trim();

        // Online for what the quick detector does not know. The second
        // detector is so big that loading it can stall the whole page, so
        // it is only for when Gemini can't be used.

        const online = !options.detector &&
            !!spokenName && spokenName.length <= 60 && mayLookOnline() &&
            (!target || window.VisionObjects.needsSecond(target.labels));

        if (!target && !online) {

            if (activeTarget || pendingSearch) {
                stopSearch(false);
            }

            window.VisionLocate.offer(objectName);

            return;

        }

        window.VisionApp.stopTasks();

        window.VisionLocate.dismiss();

        if (online) {

            if (activeTarget || pendingSearch) {
                stopSearch(false);
            }

            target = {
                name: target
                    ? window.VisionObjects.displayName(target.labels[0])
                    : spokenName,
                labels: []
            };

            const search = pendingSearch = {
                startedCamera: !window.VisionApp.isCameraActive()
            };

            const ready = !search.startedCamera ||
                await window.VisionApp.startCamera();

            // Stopped, or replaced by a newer search, meanwhile.

            if (!ready || pendingSearch !== search) {
                return;
            }

        } else {

            window.VisionPicker.setName(
                window.VisionObjects.displayName(target.labels[0])
            );

            const isReady =
                window.VisionAR.isActive() &&
                !needsLoading(target);

            if (!isReady && !await prepareCamera(target)) {
                return;
            }

        }

        lastSpokenName = objectName;

        // This search replaces any that is still waiting.

        pendingSearch = null;

        activeTarget = target;

        stablePosition = null;
        candidatePosition = null;
        lastSeen = null;

        consecutiveFrames = 0;
        missingFrames = 0;

        localSeenAt = 0;
        remoteSeenAt = 0;

        lastSightingAt = Date.now();
        aheadSince = null;

        guide = window.VisionGuide.createGuide(target.name, {
            say: announce
        });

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

        announce(`Looking for your ${target.name}.${lastSeenText}`);

        updateBeacon();

        watch(target);

    }


    // ======================================
    // LOOKING ONLINE
    // The detector in the browser is quick but misses a lot. While it sees
    // nothing, Gemini looks at a picture every couple of seconds.
    // ======================================

    async function watch(target) {

        watcher?.abort();

        const request = watcher = new AbortController();

        const { signal } = request;

        const { sleep, capture, post } = window.VisionShot;

        let failures = 0;

        while (!signal.aborted && activeTarget === target) {

            // The detector gets the first try, and the words time to end.

            await sleep(900);

            if (signal.aborted || activeTarget !== target) {
                return;
            }

            if (!window.VisionApp.isCameraActive()) {

                stopSearch(false);

                return;

            }

            if (finishIfDone(target.name)) {
                return;
            }

            const quiet = somethingElse() || isSteeringHand() ||
                Date.now() - localSeenAt < 1500;

            if (quiet) {
                continue;
            }

            if (!mayLookOnline()) {

                sayMissing();

                continue;

            }

            // A busy service can take seconds. A soft tick says that it is
            // still looking.

            const ticking = setInterval(() => {

                if (Date.now() - remoteSeenAt > REMOTE_HOLD) {
                    window.VisionAssist?.sound("working");
                }

            }, 1500);

            try {

                const video = document.getElementById("cameraVideo");

                const { videoWidth: width, videoHeight: height } = video;

                const facing = getFacing();

                const result = await post("/spot", {
                    name: target.name, facing, image: capture(768, 0.8)
                }, signal);

                if (signal.aborted || activeTarget !== target) {
                    return;
                }

                failures = 0;

                if (result.found) {

                    const [object] = window.VisionSpatial.processDetections(
                        [window.VisionSpatial.fromGeminiBox(
                            result.box, target.name, width, height
                        )],
                        width, height, { mirrored: facing === "user" }
                    );

                    sighted(object);

                } else if (Date.now() - localSeenAt > 1500) {

                    sayMissing();

                }

            } catch (error) {

                if (signal.aborted) {
                    return;
                }

                console.error(error);

                // Once, then carry on: a busy service often recovers.

                if (++failures === 3 && !speechBusy()) {
                    announce(
                        "I can't use the online helper right now, so I may " +
                        "miss it."
                    );
                }

                await sleep(2000);

            } finally {

                clearInterval(ticking);

            }

        }

    }


    function noteSighting(object) {

        lastSightingAt = Date.now();

        const { key } =
            window.VisionGuide.direction(object, getFacing());

        aheadSince = key === "ahead" ? aheadSince ?? Date.now() : null;

    }


    function finishIfDone(name) {

        // Guiding a hand takes as long as it takes.

        if (isSteeringHand()) {
            lastSightingAt = Date.now();
            return false;
        }

        const now = Date.now();

        const arrived = aheadSince !== null && now - aheadSince > ARRIVED;

        if (!arrived && now - lastSightingAt <= GIVE_UP) {
            return false;
        }

        stopSearch(false);

        announce(arrived
            ? `Your ${name} is right in front of you. I've stopped looking.`
            : `I couldn't find your ${name}. Say find my ${name} to try again.`
        );

        return true;

    }


    function sayMissing() {

        aheadSince = null;

        if (!canSayDirections()) {
            return;
        }

        const words = guide?.missing(getFacing(), speechBusy());

        if (words) {
            setText(finderStatus, words);
        }

    }


    // Found by the online look. One sighting is enough.

    function sighted(object) {

        if (!object || !activeTarget) {
            return;
        }

        remoteSeenAt = Date.now();

        noteSighting(object);

        lastSeen = object;
        missingFrames = 0;

        stablePosition = {
            direction: object.direction,
            vertical: object.vertical
        };

        updateDirection(stablePosition);

        if (!isSteeringHand()) {
            window.VisionBeacon.update(object);
        }

        const words = guide.seen(
            object, getFacing(), speechBusy() || !canSayDirections()
        );

        setText(
            finderStatus,
            `${capitalize(activeTarget.name)}: ${words}`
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

        watcher?.abort();
        watcher = null;
        guide = null;

        if (startedCamera) {
            window.VisionApp.stopCamera();
        }

        stablePosition = null;
        candidatePosition = null;
        lastSeen = null;

        consecutiveFrames = 0;
        missingFrames = 0;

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

            // What Gemini saw a moment ago still stands.

            if (
                missingFrames >= REQUIRED_FRAMES * 3 &&
                Date.now() - remoteSeenAt > REMOTE_HOLD
            ) {

                if (stablePosition) {

                    if (!isSteeringHand()) {
                        window.VisionBeacon.lost();
                    }

                    stablePosition = null;
                    lastSeen = null;

                    updateDirection(null);

                }

                sayMissing();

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

        localSeenAt = Date.now();

        noteSighting(selectedObject);

        window.VisionMemory.showForSearch(null);

        if (!isSamePosition(stablePosition, position)) {

            stablePosition = position;

            updateDirection(position);

        }

        const reach = range
            ? `, ${window.VisionDistance.describeBand(range.band)}`
            : "";

        // "Right of the laptop." It stays on the page.

        const landmark = relation ? ` ${capitalize(relation.text)}.` : "";

        setText(
            finderStatus,
            `${capitalize(activeTarget.name)}, ${describe(position)}${reach}.` +
            landmark
        );

        guide.seen(
            selectedObject, getFacing(),
            speechBusy() || !canSayDirections()
        );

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

        // True also while a search is still getting ready.
        isSearching() {
            return !!(activeTarget || pendingSearch);
        },

        getTarget() {
            return activeTarget?.labels[0] ?? activeTarget?.name ?? null;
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
            return !!activeTarget?.labels.length &&
                window.VisionObjects.needsSecond(activeTarget.labels);
        },

        // The confirmed zone, or null. The overlay outlines it.

        getPosition() {
            return stablePosition;
        }

    };

})();
