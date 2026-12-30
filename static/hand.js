
/* ==========================================
   VISIONVOICE — HAND GUIDANCE

   Leads the user's hand to the object the finder follows.
   The camera must stay still. The hand model loads the first
   time it is needed and runs in the browser.

   It can't tell when a hand touches something, so it never
   says so.
========================================== */

(() => {

    // Things that cut, burn or give a shock.

    const UNSAFE = new Set([
        "knife", "scissors", "oven", "stove", "toaster", "microwave",
        "kettle", "power outlet"
    ]);

    const MAY_BE_HOT = new Set(["cup", "bowl", "pot", "teapot"]);

    const LIVING = new Set(["person", "cat", "dog"]);


    // How close the hand point must come to the middle of the object, as a
    // part of its size. Harder to enter than to leave.
    const ENTER = 0.35;
    const LEAVE = 0.6;

    // Small objects still need some room, as a part of the picture's width.
    const LEAST_ROOM = 0.035;

    // A hidden object is remembered this long.
    const HOLD_TIME = 2000;

    // The hand counts as near an object within this part of its size.
    const NEAR = 0.8;

    // Usual sizes of a palm in centimetres, by the numbers of two points.
    const PALM = [[0, 5, 9.5], [5, 17, 7.5], [0, 17, 8.5]];

    // The hand must be this much nearer than the nearest likely object.
    const CLEARLY_NEARER = 0.75;

    // A small part of the picture has changed when its brightness differs by
    // this much, from 0 to 255.
    const BLOCK_CHANGE = 8;

    const SPEECH_GAP = 2500;
    const REPEAT_AFTER = 6000;
    const NO_HAND_AFTER = 3000;

    // The model is less sure of things that only look like a hand.
    const HAND_SCORE = 0.7;


    // ======================================
    // PURE RULES, TESTED IN tests/test-hand.js
    // Everything uses the user's own left and right, as turned by
    // spatial.js.
    // ======================================

    // Between the tips of the thumb and the index finger.

    function getHandPoint(points) {

        return {
            x: (points[4].x + points[8].x) / 2,
            y: (points[4].y + points[8].y) / 2
        };

    }


    // How far the hand is from the camera, in centimetres. A palm seen from
    // the side looks small, so the largest of three measures counts.

    function estimateHandDistance(points, focalPixels) {

        return Math.min(...PALM.map(([from, to, size]) =>
            size * focalPixels / Math.max(1, Math.hypot(
                points[from].x - points[to].x,
                points[from].y - points[to].y
            ))
        ));

    }


    // hand: { x, y, distance? }, target: { bbox, low? } where "low" is the
    // nearest likely distance, view: { facing, looking, width }.
    // Returns { state, direction, closeness, gapX, gapY }. "state" is
    // "moving", "over" or "further". One direction at a time, the larger
    // gap first. "previous" is the state before.

    function getGuidance(hand, target, view, previous = null) {

        const [x, y, width, height] = target.bbox;

        const gapX = x + width / 2 - hand.x;
        const gapY = y + height / 2 - hand.y;

        const wasOver = previous === "over" || previous === "further";

        const part = wasOver ? LEAVE : ENTER;

        const least = view.width * LEAST_ROOM * (wasOver ? 1.7 : 1);

        const roomX = Math.max(width * part, least);
        const roomY = Math.max(height * part, least);

        const over = Math.abs(gapX) <= roomX && Math.abs(gapY) <= roomY;

        const gap = Math.max(Math.abs(gapX) - roomX, Math.abs(gapY) - roomY, 0);

        const result = {
            closeness: 1 - Math.min(1, gap / (view.width / 2)),
            gapX,
            gapY
        };

        if (over) {

            // "Further" is away from the camera. When the camera points at
            // the user that would be towards themselves, so it isn't said.

            const short = view.facing !== "user" &&
                hand.distance && target.low &&
                hand.distance < target.low * CLEARLY_NEARER;

            return { ...result, state: short ? "further" : "over", direction: null };

        }

        // Only a direction that is still off.

        const sideways = Math.abs(gapX) > roomX &&
            (Math.abs(gapX) >= Math.abs(gapY) || Math.abs(gapY) <= roomY);

        return {
            ...result,
            state: "moving",
            direction: sideways
                ? gapX > 0 ? "right" : "left"
                : gapY > 0 ? "down" : "up"
        };

    }


    // For a camera that looks down at a table, the top of the picture is
    // further from the user. When the camera points at the user, as on a
    // laptop, it is the side nearest to them.

    function describeMove(direction, { looking, facing }) {

        if (looking === "down" && ["up", "down"].includes(direction)) {

            return (direction === "up") === (facing !== "user")
                ? "Further away."
                : "Closer to you.";

        }

        return {
            left: "Left.",
            right: "Right.",
            up: "Up a little.",
            down: "Down a little."
        }[direction];

    }


    // True when most of the picture changed. A hand changes only a part.
    // Both are small grey pictures of the same size.

    function hasCameraMoved(before, after, width) {

        const BLOCK = 4;

        const height = before.length / width;

        const columns = Math.floor(width / BLOCK);
        const rows = Math.floor(height / BLOCK);

        const changes = [];

        // The camera changing its own brightness is not movement. The middle
        // difference ignores a hand, which changes only a part.

        const shift = Array.from(after, (value, i) => value - before[i])
            .sort((a, b) => a - b)[Math.floor(after.length / 2)];

        for (let row = 0; row < rows; row++) {

            for (let column = 0; column < columns; column++) {

                let change = 0;

                for (let i = 0; i < BLOCK * BLOCK; i++) {

                    const at = (row * BLOCK + Math.floor(i / BLOCK)) * width +
                        column * BLOCK + i % BLOCK;

                    change += Math.abs(after[at] - before[at] - shift);

                }

                changes.push(change / (BLOCK * BLOCK));

            }

        }

        const changed = changes.filter(change => change > BLOCK_CHANGE);

        return changed.length > changes.length / 2;

    }


    // Remembers where the object was while the hand covers it.

    function createHold() {

        let seen = null;

        return {

            // Returns the object to guide to, or null. "target" is null when
            // it was not detected. "picture" is { grey, width }.

            update(target, hand, picture, now) {

                if (target) {

                    seen = { target, picture, at: now };

                    return target;

                }

                if (!seen) {
                    return null;
                }

                const [x, y, width, height] = seen.target.bbox;

                const near = hand &&
                    hand.x > x - width * NEAR &&
                    hand.x < x + width * (1 + NEAR) &&
                    hand.y > y - height * NEAR &&
                    hand.y < y + height * (1 + NEAR);

                if (
                    !near ||
                    now - seen.at > HOLD_TIME ||
                    hasCameraMoved(
                        seen.picture.grey, picture.grey, picture.width
                    )
                ) {

                    // Never guide to an older place.

                    seen = null;

                    return null;

                }

                return seen.target;

            }

        };

    }


    // Decides what to say and when. Give it every state, and say what it
    // returns.

    function createTalker(name) {

        let last = null;
        let lastTime = -Infinity;
        let handSeenAt = null;
        let handMissed = false;

        return {

            next({ state, text, hand }, now, allowed = true) {

                handSeenAt ??= now;

                if (hand) {
                    handSeenAt = now;
                    handMissed = false;
                }

                let message = text;

                if (state === "nohand") {

                    if (handMissed || now - handSeenAt < NO_HAND_AFTER) {
                        return null;
                    }

                    message = "I can't see your hand.";

                } else if (state === "over") {

                    message = `Your hand is over the ${name}. Reach slowly.`;

                } else if (state === "further") {

                    message = "Reach further.";

                } else if (state === "lost") {

                    message = `Lost sight of the ${name}. ` + (hand
                        ? "Move your hand away for a moment."
                        : "Look around slowly.");

                }

                const repeats = state === "moving" || state === "further";

                if (
                    !allowed ||
                    now - lastTime < SPEECH_GAP ||
                    message === last &&
                        !(repeats && now - lastTime >= REPEAT_AFTER)
                ) {
                    return null;
                }

                handMissed = state === "nohand";
                last = message;
                lastTime = now;

                return message;

            }

        };

    }


    // Why a hand may not be guided to these labels, or null.

    function refuse({ name, labels }) {

        const verb = window.VisionObjects.isPlural(name) ? "them" : "it";

        if (labels.some(label => UNSAFE.has(label))) {
            return `I can find the ${name}, but I won't guide your hand to ${verb}.`;
        }

        if (labels.some(label => LIVING.has(label))) {
            return "I can only guide your hand to things.";
        }

        return null;

    }


    // ======================================
    // THE HAND MODEL
    // ======================================

    const { vendor, models } = document.currentScript?.dataset ?? {};

    let loading = null;

    let model = null;


    function loadModel() {

        loading ??= (async () => {

            await new Promise((resolve, reject) => {

                const script = document.createElement("script");

                script.src = vendor + "hand-pose-detection.min.js";
                script.onload = resolve;
                script.onerror = () =>
                    reject(new Error("The hand library did not load."));

                document.head.append(script);

            });

            const library = window.handPoseDetection;

            model = await library.createDetector(
                library.SupportedModels.MediaPipeHands,
                {
                    runtime: "tfjs",
                    modelType: "lite",
                    maxHands: 1,
                    detectorModelUrl: models + "hand_detector_lite/model.json",
                    landmarkModelUrl: models + "hand_landmark_lite/model.json"
                }
            );

        })();

        // A failure may be tried again.

        loading.catch(() => {
            loading = null;
        });

        return loading;

    }


    // ======================================
    // LIVE GUIDANCE
    // ======================================

    const guideBtn = document.getElementById("guideHandBtn");

    const PICTURE_WIDTH = 640;
    const GREY_WIDTH = 48;

    // How long a hand or an object may be missed before it counts.
    const SHORT_MISS = 400;

    // The second object detector is slow, so the hand is looked at more
    // often in between.
    const LOOKS_WITH_SECOND = 4;
    const REST = 60;

    const canvas = document.createElement?.("canvas");
    const small = document.createElement?.("canvas");

    // { name, hold, talker, ... } while guidance runs.
    let guidance = null;

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    function getFacing() {

        return document.documentElement.dataset.cameraFacing;

    }


    // ---------- Which way the camera looks ----------

    // From the phone's tilt sensor, or null without one. The setting is used
    // then.

    let tilt = null;

    function watchTilt(event) {

        // Flat on a table is 0 and upright is 90.

        if (Number.isFinite(event.beta)) {
            tilt = Math.abs(event.beta) < 45 ? "down" : "level";
        }

    }


    function getView(width) {

        return {
            facing: getFacing(),
            looking: tilt && getFacing() !== "user"
                ? tilt
                : document.documentElement.dataset.cameraView,
            width
        };

    }


    // ---------- Starting and stopping ----------

    async function start(spokenName = null) {

        const finder = window.VisionFinder;

        let target = finder.getSearch();

        if (spokenName) {

            target = window.VisionObjects.resolve(spokenName);

            if (!target) {

                speak(window.VisionObjects.describeUnsupported(spokenName));

                return;

            }

        } else if (!target) {

            speak(
                "Tell me what to look for. Say, guide my hand to the bottle."
            );

            return;

        }

        // A search that only looks online is too slow to steer a hand by.

        if (!target.labels.length) {

            spokenName = target.name;

            target = window.VisionObjects.resolve(spokenName);

            if (!target) {

                speak(
                    `I can't guide your hand to the ${spokenName}. ` +
                    "Follow the spoken directions."
                );

                return;

            }

        }

        const refusal = refuse(target);

        if (refusal) {

            speak(refusal);

            return;

        }

        // Stops anything else that is running, and a search for something
        // else. This one goes on.

        const following = finder.getSearch()?.labels.join() ===
            target.labels.join();

        if (following) {
            window.VisionApp.stopTasks();
        } else {

            await finder.start(spokenName, { detector: true });

            // The camera failed, or the user stopped it meanwhile. The
            // finder has said so.

            if (finder.getSearch()?.labels.join() !== target.labels.join()) {
                return;
            }

        }

        const run = guidance = {
            name: target.name,
            hot: target.labels.some(label => MAY_BE_HOT.has(label)),
            hold: createHold(),
            talker: createTalker(target.name),
            steering: false,
            state: null,
            hand: null,
            handAt: 0,
            foundAt: 0,
            marker: null
        };

        window.addEventListener("deviceorientation", watchTilt);

        updateButton();

        const slow = setTimeout(() => {

            if (guidance === run) {
                speak("Getting hand guidance ready.");
            }

        }, 1000);

        try {

            await loadModel();

        } catch (error) {

            console.error("Hand guidance error:", error);

            if (guidance === run) {
                fail();
            }

        } finally {

            clearTimeout(slow);

        }

    }


    function finish() {

        guidance = null;

        tilt = null;

        window.removeEventListener("deviceorientation", watchTilt);

        updateButton();

        window.VisionAR.redraw();

    }


    function dismiss() {

        if (guidance) {
            finish();
        }

    }


    // Ends the search too, so that the finder does not go on talking about
    // something the user may be holding.

    function stop() {

        if (!guidance) {
            return;
        }

        finish();

        window.VisionFinder.stop(false);

        speak("Hand guidance stopped.");

    }


    function fail() {

        finish();

        speak("Hand guidance is not working. The search goes on without it.");

    }


    // ---------- One step, called by ar.js after each detection ----------

    // The two models never run at the same time.

    async function step(video, second) {

        const run = guidance;

        if (!run || !model) {
            return;
        }

        try {

            const looks = second ? LOOKS_WITH_SECOND : 1;

            for (let look = 0; look < looks; look++) {

                if (look) {
                    await sleep(REST);
                }

                await lookAtHand(run, video);

                if (guidance !== run || !video.videoWidth) {
                    return;
                }

            }

        } catch (error) {

            console.error("Hand guidance error:", error);

            if (guidance === run) {
                fail();
            }

        }

    }


    function takePicture(video) {

        const scale = Math.min(1, PICTURE_WIDTH / video.videoWidth);

        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);

        canvas.getContext("2d")
            .drawImage(video, 0, 0, canvas.width, canvas.height);

        small.width = GREY_WIDTH;
        small.height =
            Math.round(GREY_WIDTH * canvas.height / canvas.width);

        const context = small.getContext("2d", { willReadFrequently: true });

        context.drawImage(canvas, 0, 0, small.width, small.height);

        const { data } =
            context.getImageData(0, 0, small.width, small.height);

        const grey = new Uint8Array(small.width * small.height);

        for (let i = 0; i < grey.length; i++) {
            grey[i] = (data[i * 4] + data[i * 4 + 1] * 2 + data[i * 4 + 2]) / 4;
        }

        return { scale, grey, width: GREY_WIDTH };

    }


    // The hand in the pixels of the camera picture, or null.

    async function findHand(scale, frameWidth) {

        const [found] = await model.estimateHands(canvas);

        if (!found || found.score < HAND_SCORE) {
            return null;
        }

        const points = found.keypoints.map(({ x, y }) =>
            window.VisionSpatial.turnPoint(
                { x: x / scale, y: y / scale },
                frameWidth,
                getFacing() === "user"
            )
        );

        const focal = window.VisionDistance.getFocal() *
            Math.max(canvas.width, canvas.height) / scale;

        return {
            ...getHandPoint(points),
            distance: estimateHandDistance(points, focal)
        };

    }


    async function lookAtHand(run, video) {

        const picture = takePicture(video);

        const width = video.videoWidth;

        const found = await findHand(picture.scale, width);

        if (guidance !== run) {
            return;
        }

        const now = performance.now();

        // Smooth, so that small jumps don't change the direction.

        if (found) {

            const { hand } = run;

            run.hand = hand
                ? {
                    x: (hand.x + found.x) / 2,
                    y: (hand.y + found.y) / 2,
                    distance: (hand.distance + found.distance) / 2
                }
                : found;

            run.handAt = now;

        } else if (now - run.handAt > SHORT_MISS) {

            run.hand = null;

        }

        const object = window.VisionFinder.getObject();

        // The finder goes first. Guidance starts once it has found the
        // object, and takes over the beacon and the speech.

        if (!run.steering) {

            if (!object || !window.VisionFinder.getPosition()) {
                return;
            }

            run.steering = true;

            window.VisionBeacon.pause();

            run.opening = "Keep still. Hold your hand out in front of you." +
                (run.hot ? " It may be hot." : "");

        }

        if (run.opening) {

            if (!mayTalk()) {
                return;
            }

            speak(run.opening);

            run.opening = null;
            run.openedAt = now;

            return;

        }

        if (object) {
            run.foundAt = now;
        }

        const target = run.hold.update(object, run.hand, picture, now);

        if (!target) {

            run.marker = null;
            run.state = null;

            window.VisionAR.redraw();

            // One missed detection is common.

            if (now - run.foundAt > SHORT_MISS) {
                tell(run, { state: "lost", hand: run.hand }, now);
            }

            return;

        }

        if (!run.hand) {

            run.marker = null;
            run.state = null;

            window.VisionAR.redraw();

            tell(run, { state: "nohand", hand: null }, now);

            return;

        }

        const view = getView(width);

        const guide = getGuidance(run.hand, {
            bbox: target.bbox,
            low: window.VisionDistance.estimateNow(target)?.low
        }, view, run.state);

        run.state = guide.state;

        const [x, y, boxWidth, boxHeight] = target.bbox;

        run.marker = {
            hand: { x: run.hand.x, y: run.hand.y },
            target: { x: x + boxWidth / 2, y: y + boxHeight / 2 }
        };

        window.VisionAR.redraw();

        moveBeacon(guide, width);

        tell(run, {
            state: guide.state,
            text: guide.direction && describeMove(guide.direction, view),
            hand: run.hand
        }, now);

    }


    // The beacon gives the way from the hand to the object.

    function moveBeacon({ state, gapX, gapY }, width) {

        if (document.documentElement.dataset.guidance === "voice") {
            return;
        }

        if (state !== "moving") {

            window.VisionBeacon.update({ offsetX: 0, offsetY: 0 });

            return;

        }

        // It may only sound "centred" when the hand is over the object.

        const furthest = Math.max(Math.abs(gapX), Math.abs(gapY));

        const size = Math.min(1, Math.max(0.35, furthest / (width / 2)));

        window.VisionBeacon.update({
            offsetX: gapX / furthest * size,
            offsetY: -gapY / furthest * size
        });

    }


    function mayTalk() {

        return !window.VisionVoice.isBusy() &&
            !window.VisionBeacon.isExamplePlaying();

    }


    // In "Beacon only", directions are left to the beacon.

    function tell(run, news, now) {

        const quiet = document.documentElement.dataset.guidance === "beacon" &&
            !["over", "lost"].includes(news.state);

        // Give the user time to move after the opening.

        const allowed =
            mayTalk() && !quiet && now - run.openedAt > SPEECH_GAP;

        const message = run.talker.next(news, now, allowed);

        if (message) {
            speak(message);
        }

    }


    // ======================================
    // BUTTON AND PAGE EVENTS
    // ======================================

    function updateButton() {

        if (!guideBtn) {
            return;
        }

        const target = window.VisionFinder.getSearch();

        const offered = !!target && !refuse(target) &&
            !!window.VisionFinder.getPosition();

        const show = !!guidance || offered;

        // While a found object is lost for a moment the button stays, so it
        // does not jump away from a finger or the keyboard.

        const keep = !guideBtn.hidden && !!target && !refuse(target);

        if (!show && !keep && document.activeElement === guideBtn) {
            document.getElementById("findObjectBtn").focus();
        }

        guideBtn.hidden = !show && !keep;

        setText(guideBtn, guidance ? "Stop guiding" : "Guide my hand");

    }


    guideBtn?.addEventListener("click", () => {

        if (guidance) {
            stop();
        } else {
            start();
        }

    });


    // finder.js loads first, so it has already taken in this result.

    document.addEventListener("visionvoice:detections", updateButton);

    document.addEventListener("visionvoice:ar-stopped", () => {

        dismiss();

        updateButton();

    });

    document.addEventListener("visionvoice:voice-state", event => {

        if (event.detail.asleep) {
            dismiss();
        }

    });

    document.addEventListener("visibilitychange", () => {

        if (document.hidden) {
            dismiss();
        }

    });

    window.addEventListener("pagehide", dismiss);


    // ======================================
    // PUBLIC INTERFACE
    // ======================================

    window.VisionHand = {

        start,

        stop,

        isActive() {
            return !!guidance;
        },

        // True once it has taken over from the finder's own directions.

        isSteering() {
            return !!guidance?.steering;
        },

        // For the overlay: { hand, target }, or null.

        getMarker() {
            return guidance?.marker ?? null;
        },

        step,

        updateButton,

        // The same names as the other tasks, for Escape and "stop".

        cancel: stop,

        dismiss,

        isBusy() {
            return !!guidance;
        },

        rules: {
            getHandPoint,
            estimateHandDistance,
            getGuidance,
            describeMove,
            hasCameraMoved,
            createHold,
            createTalker,
            refuse
        }

    };

})();
