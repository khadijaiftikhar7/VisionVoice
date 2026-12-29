
/* ==========================================
   VISIONVOICE — CAMERA COACH

   Notices when the picture is dark, blurred or
   badly framed, and says how to fix it.
========================================== */

(() => {

    // ======================================
    // FROM PICTURE TO WORDS
    // Pure functions, so they can be tested without a camera.
    // ======================================

    // Brightness, spread and change run from 0 to 255, shares from 0 to 1.

    const LIMITS = {

        coveredBrightness: 14,
        coveredSpread: 6,

        dark: 45,
        blackShare: 0.75,

        bright: 215,
        whiteShare: 0.5,

        moving: 12,

        // Part of the best recent sharpness.
        blurry: 0.4,

        // Below this there is too little detail to judge sharpness.
        plainSpread: 12

    };

    const PICTURE_TIPS = {
        covered: "The camera may be covered.",
        dark: "It's too dark. Turn on a light.",
        bright: "It's too bright. Turn away from the light.",
        moving: "Hold still.",
        blurry: "Hold still."
    };

    const NO_PERSON = "I can't see you yet. Come in front of the camera.";

    const NO_OBJECTS =
        "I can't see any objects yet. Turn slowly, or move back a little.";


    // Large things rarely fit in the picture, so being cut off is normal.

    const LARGE = new Set([
        "dining table", "bed", "couch", "refrigerator", "oven", "sink",
        "toilet", "bench", "chair", "tv", "stove", "washing machine",
        "cupboard", "mirror", "wheelchair", "tap", "power outlet"
    ]);

    // Nobody can hold these up in the right place on request.

    const NOT_HELD = new Set(["person", "cat", "dog"]);

    // An edge closer than this part of the picture counts as cut off.
    const EDGE = 0.015;

    // Percent of the picture.
    const SMALL_COVERAGE = 1.5;


    // "grey" and "previous" hold one byte for each pixel.

    function measure(grey, width, previous = null) {

        const count = grey.length;

        const height = count / width;

        const average = pixels =>
            pixels.reduce((total, value) => total + value, 0) / count;

        const brightness = average(grey);

        let squares = 0;
        let black = 0;
        let white = 0;

        for (const value of grey) {

            squares += (value - brightness) ** 2;

            if (value <= 25) {
                black++;
            } else if (value >= 250) {
                white++;
            }

        }

        const variance = squares / count;

        // How much each pixel differs from its neighbours. Dividing by
        // the variance keeps a change of light from looking like blur.

        let detail = 0;

        for (let y = 1; y < height - 1; y++) {

            for (let x = 1; x < width - 1; x++) {

                const i = y * width + x;

                detail += (
                    4 * grey[i] - grey[i - 1] - grey[i + 1] -
                    grey[i - width] - grey[i + width]
                ) ** 2;

            }

        }

        // The camera changing its own brightness is not movement.

        let change = 0;

        if (previous?.length === count) {

            const shift = brightness - average(previous);

            for (let i = 0; i < count; i++) {
                change += Math.abs(grey[i] - previous[i] - shift);
            }

        }

        return {
            brightness,
            spread: Math.sqrt(variance),
            blackShare: black / count,
            whiteShare: white / count,
            sharpness: variance ? detail / count / variance : 0,
            change: change / count
        };

    }


    // The most important problem, or null.

    function findPictureProblem(reading, bestSharpness = 0) {

        if (
            reading.brightness < LIMITS.coveredBrightness &&
            reading.spread < LIMITS.coveredSpread
        ) {
            return "covered";
        }

        if (
            reading.brightness < LIMITS.dark ||
            reading.blackShare > LIMITS.blackShare
        ) {
            return "dark";
        }

        if (
            reading.brightness > LIMITS.bright ||
            reading.whiteShare > LIMITS.whiteShare
        ) {
            return "bright";
        }

        if (reading.change > LIMITS.moving) {
            return "moving";
        }

        if (
            reading.spread >= LIMITS.plainSpread &&
            reading.sharpness < bestSharpness * LIMITS.blurry
        ) {
            return "blurry";
        }

        return null;

    }


    // The box has already been flipped by spatial.js for a camera that
    // points at the user, so these are the user's own left and right.

    function getCutOffSides([x, y, boxWidth, boxHeight], width, height) {

        const sides = [];

        if (x <= width * EDGE) {
            sides.push("left");
        }

        if (x + boxWidth >= width * (1 - EDGE)) {
            sides.push("right");
        }

        if (y <= height * EDGE) {
            sides.push("top");
        }

        if (y + boxHeight >= height * (1 - EDGE)) {
            sides.push("bottom");
        }

        return sides;

    }


    function isPerson(object) {

        return object.label === "person";

    }


    // Moving the camera goes towards the missing part. Moving a thing or
    // a person goes away from the edge, which is the opposite way.

    function describeFraming(object, sides, facing) {

        const atUser = facing === "user";

        const plural = window.VisionObjects.isPlural(object.name);

        if (atUser && isPerson(object)) {

            return sides.length > 1 || sides[0] === "top"
                ? "Move back a little. You are too close."
                : `Move a little to your ${opposite(sides[0])}.`;

        }

        if (sides.length > 1) {

            return atUser
                ? `Move the ${object.name} away from the camera a little. ` +
                    `${plural ? "They're" : "It's"} too close.`
                : `Move back a little. The ${object.name} ` +
                    `${plural ? "are" : "is"} too close.`;

        }

        const [side] = sides;

        if (atUser) {

            return {
                left: `Move the ${object.name} to your right.`,
                right: `Move the ${object.name} to your left.`,
                top: `Move the ${object.name} down a little.`,
                bottom: `Move the ${object.name} up a little.`
            }[side];

        }

        return `Move the camera ${
            { top: "up", bottom: "down" }[side] || side
        }.`;

    }


    function opposite(side) {

        return side === "left" ? "right" : "left";

    }


    // Only things the finder offers. Advice about a car or a traffic light
    // would suggest the app can judge a road.

    function isOffered(label) {

        return window.VisionObjects.categories.some(category =>
            category.objects.some(object => object.label === label)
        );

    }


    // One tip about where things are in the picture, or null. Objects come
    // from VisionSpatial, largest first. "target" is the object being
    // searched for: { name, matches }.

    function findFramingProblem({
        objects, width, height, facing, target = null
    }) {

        // A person cut off at the bottom is normal for a webcam.

        const cutOff = object =>
            getCutOffSides(object.bbox, width, height).filter(
                side => side !== "bottom" || !isPerson(object)
            );

        const advise = object => {

            const sides = cutOff(object);

            return sides.length
                ? describeFraming(object, sides, facing)
                : null;

        };

        if (target) {

            const found = objects.find(target.matches);

            if (!found || LARGE.has(found.label)) {
                return null;
            }

            if (found.coverage < SMALL_COVERAGE && !cutOff(found).length) {

                return facing === "user" && !isPerson(found)
                    ? `Move the ${found.name} closer to the camera.`
                    : `Move closer to the ${found.name}.`;

            }

            return advise(found);

        }

        if (facing === "user") {

            const person = objects.find(isPerson);

            if (!person) {
                return NO_PERSON;
            }

            const advice = advise(person);

            if (advice) {
                return advice;
            }

        }

        // With something fully in view, the picture is useful as it is.

        const things = facing === "user"
            ? objects.filter(object => !NOT_HELD.has(object.label))
            : objects;

        if (things.some(object => !cutOff(object).length)) {
            return null;
        }

        const subject = things.find(object =>
            isOffered(object.label) &&
            !LARGE.has(object.label) &&
            !isPerson(object)
        );

        return subject ? advise(subject) : null;

    }


    // "you, a bottle and a laptop"

    function listObjects(objects, facing) {

        const names = [...new Set(objects.map(object =>
            facing === "user" && isPerson(object)
                ? "you"
                : window.VisionObjects.withArticle(object.name)
        ))].sort((a, b) => (b === "you") - (a === "you"));

        const spoken = names.slice(0, 3);

        if (names.length > 3) {
            spoken.push("other things");
        }

        const last = spoken.pop();

        return spoken.length ? `${spoken.join(", ")} and ${last}` : last;

    }


    // What is in view, then what to do about it. "tip" is about framing.

    function describeView({ objects, facing, tip }) {

        if (!objects.length) {
            return tip || NO_OBJECTS;
        }

        const list = `I can see ${listObjects(objects, facing)}`;

        if (tip === NO_PERSON) {
            return `${list}, but ${NO_PERSON}`;
        }

        return tip ? `${list}. ${tip}` : `${list}.`;

    }


    // The sentence after the camera starts. "problem" is from
    // findPictureProblem. "objects" is null when they can't be checked.

    function describeStart({ problem, objects, facing, tip }) {

        if (["covered", "dark", "bright"].includes(problem)) {

            const words = PICTURE_TIPS[problem];

            return `Camera on, but ${words[0].toLowerCase()}${words.slice(1)}`;

        }

        if (problem) {
            return `Camera on. ${PICTURE_TIPS[problem]}`;
        }

        if (!objects) {

            return "Camera on. The picture is clear, but I can't check " +
                "for objects yet.";

        }

        return `Camera on. ${describeView({ objects, facing, tip })}`;

    }


    // The answer to "check my camera".

    function describePicture({ problem, objects, facing, tip, target }) {

        if (problem) {
            return PICTURE_TIPS[problem];
        }

        if (!objects) {

            return "The picture is clear, but I can't check for objects yet.";

        }

        if (target && !objects.some(target.matches)) {

            const held = facing === "user" &&
                !LARGE.has(target.label) && !NOT_HELD.has(target.label);

            return `The picture is clear, but I can't see the ${target.name} yet.` +
                (held
                    ? window.VisionObjects.isPlural(target.name)
                        ? " If you have them, hold them up in front of you, in the middle."
                        : " If you have it, hold it up in front of you, in the middle."
                    : "");

        }

        const view = describeView({ objects, facing, tip });

        return tip || !objects.length ? view : `The picture is good. ${view}`;

    }


    // The answer to "am I in the frame?".

    function describePerson({ problem, objects, facing, tip }) {

        if (facing !== "user") {

            return "The camera is set to point away from you, so I can't " +
                "check that. You can change this in Settings.";

        }

        if (problem) {
            return PICTURE_TIPS[problem];
        }

        if (!objects) {
            return "I can't check that yet. Object detection isn't ready.";
        }

        const people = objects.filter(isPerson);

        if (!people.length) {
            return NO_PERSON;
        }

        if (people.length > 1) {

            return `I can see ${people.length} people, so I can't tell ` +
                "which one is you.";

        }

        if (tip) {
            return `I can see part of you. ${tip}`;
        }

        const place = {
            Left: "on the left",
            Right: "on the right"
        }[people[0].direction] || "in the centre";

        return `Yes, I can see you ${place} of the picture.`;

    }


    // ======================================
    // TIMING
    // ======================================

    const SETTLE_TIME = 500;
    const TIP_GAP = 4000;
    const MAX_TIPS = 3;


    // Accepts a new value only after it has lasted. Undefined until then.

    function createSettler() {

        let candidate;
        let since = 0;
        let settled;

        return {

            update(value, now) {

                if (value !== candidate) {
                    candidate = value;
                    since = now;
                }

                if (now - since >= SETTLE_TIME) {
                    settled = candidate;
                }

                return settled;

            }

        };

    }


    // Decides when a tip may be spoken: once until it changes, never two
    // close together, and only so many.

    function createTipGate() {

        let settler = createSettler();

        let settled;
        let lastTip = null;
        let lastTime = -Infinity;
        let count = 0;

        function record(tip, now) {

            lastTip = tip;
            lastTime = now;
            count++;

        }

        return {

            // Returns the tip to speak now, or null. "tip" is null when
            // nothing is wrong.

            next(tip, now, allowed = true) {

                settled = settler.update(tip, now);

                // The last tip was dealt with, so it may be said again.

                if (settled !== undefined && settled !== lastTip) {
                    lastTip = null;
                }

                if (
                    !settled ||
                    tip !== settled ||
                    settled === lastTip ||
                    !allowed ||
                    count >= MAX_TIPS ||
                    now - lastTime < TIP_GAP
                ) {
                    return null;
                }

                record(settled, now);

                return settled;

            },

            // For a tip that was said as part of something else.
            record,

            // The tip that applies now, null if none, undefined if unknown.
            current: () => settled,

            // Starts counting again. The gap since the last tip still holds.
            restart() {

                settler = createSettler();
                settled = undefined;
                lastTip = null;
                count = 0;

            }

        };

    }


    // ======================================
    // WATCHING THE CAMERA
    // ======================================

    const PICTURE_WIDTH = 160;
    const TICK = 250;

    // A camera needs a moment to adjust to the light.
    const WARM_UP = 1000;

    // How far back "best recent sharpness" goes. Short, because a camera
    // that has moved on to a plainer scene is not blurred.
    const SHARPNESS_MEMORY = 3000;

    // Older positions no longer match the picture.
    const SCENE_LIFE = 2000;

    const HELP_LIMIT = 60000;

    // The start sentence waits this long for objects, and this long for
    // other speech to end.
    const REPORT_LIMIT = 3000;
    const REPORT_SPEECH_LIMIT = 10000;

    const TROUBLE = "The picture isn't great, but I'll try.";


    let timer = null;
    let canvas = null;

    // Changes when the camera starts or stops, so old work is dropped.
    let session = 0;

    let firstFrameAt = 0;
    let previousGrey = null;
    let sharpnessHistory = [];

    let problemSettler = createSettler();

    // undefined until the camera has been watched for long enough.
    let pictureProblem;
    let rawProblem;

    // The latest look: { objects, width, height, at }. "objects" is null if
    // the detector could not say.
    let scene = null;
    let looking = false;

    const gate = createTipGate();

    // Tips after the camera starts. Zero means not helping.
    let helpUntil = 0;
    let helpAloud = true;

    // While the start sentence is being prepared, tips wait for it.
    let reporting = false;

    // The user started the camera, not a feature that needed it.
    let startedByUser = false;

    // A feature waiting for a good picture.
    let waiting = null;


    function getFacing() {

        return document.documentElement.dataset.cameraFacing;

    }


    function tipsAreOn() {

        return document.documentElement.dataset.cameraTips !== "off";

    }


    function getTarget() {

        const label = window.VisionFinder?.getTarget();

        return label
            ? {
                label,
                name: window.VisionObjects.displayName(label),
                matches: window.VisionFinder.matches
            }
            : null;

    }


    function showTip(text) {

        setText(document.getElementById("cameraTip"), text || "");

    }


    // A small grey copy of the picture, or null.

    function readGrey() {

        const video = document.getElementById("cameraVideo");

        if (!video || video.readyState < 2 || !video.videoWidth) {
            return null;
        }

        canvas ??= document.createElement("canvas");

        const height = Math.round(
            PICTURE_WIDTH * video.videoHeight / video.videoWidth
        );

        if (canvas.height !== height || canvas.width !== PICTURE_WIDTH) {
            canvas.width = PICTURE_WIDTH;
            canvas.height = height;
        }

        const context = canvas.getContext("2d", { willReadFrequently: true });

        context.drawImage(video, 0, 0, PICTURE_WIDTH, height);

        const { data } =
            context.getImageData(0, 0, PICTURE_WIDTH, height);

        const grey = new Uint8Array(data.length / 4);

        for (let i = 0; i < grey.length; i++) {

            grey[i] = (
                data[i * 4] * 77 +
                data[i * 4 + 1] * 150 +
                data[i * 4 + 2] * 29
            ) >> 8;

        }

        return grey;

    }


    function readPicture(now) {

        const grey = readGrey();

        if (!grey) {
            return;
        }

        const startedAt = performance.now();

        const reading = measure(grey, PICTURE_WIDTH, previousGrey);

        previousGrey = grey;

        firstFrameAt ||= now;

        if (now - firstFrameAt < WARM_UP) {
            return;
        }

        sharpnessHistory = sharpnessHistory.filter(
            item => now - item.at < SHARPNESS_MEMORY
        );

        sharpnessHistory.push({ at: now, sharpness: reading.sharpness });

        const best = Math.max(
            ...sharpnessHistory.map(item => item.sharpness)
        );

        rawProblem = findPictureProblem(reading, best);

        pictureProblem = problemSettler.update(rawProblem, now);

        showReadings(reading, best, performance.now() - startedAt);

    }


    // On the page only when Flask runs in debug mode.

    function showReadings(reading, best, duration) {

        const element = document.getElementById("coachReadings");

        if (!element) {
            return;
        }

        const percent = share => `${Math.round(share * 100)}%`;

        setText(
            element,
            `Development only. Light ${Math.round(reading.brightness)}, ` +
            `spread ${Math.round(reading.spread)}, ` +
            `black ${percent(reading.blackShare)}, ` +
            `white ${percent(reading.whiteShare)}, ` +
            `change ${reading.change.toFixed(1)}, ` +
            `sharpness ${percent(best ? reading.sharpness / best : 1)} ` +
            `of best. Result: ${rawProblem || "good"}. ` +
            `${duration.toFixed(1)} ms.`
        );

    }


    // Ask the detector for the objects in view, one request at a time.

    async function lookForObjects() {

        if (looking) {
            return;
        }

        looking = true;

        const activeSession = session;
        const facing = getFacing();

        const result = await window.VisionAR.look();

        looking = false;

        // Left and right may have been swapped in the meantime.

        if (activeSession === session && facing === getFacing()) {

            scene = {
                objects: null,
                ...result,
                at: performance.now()
            };

        }

    }


    function currentScene(now) {

        return scene && now - scene.at < SCENE_LIFE ? scene : null;

    }


    function framingTip(view, target) {

        return view?.objects
            ? findFramingProblem({ ...view, facing: getFacing(), target })
            : null;

    }


    // ======================================
    // GIVING TIPS
    // ======================================

    // Undefined means there is no answer yet.

    function findHelpTip(now) {

        const target = getTarget();

        // The finder asks the user to move the camera slowly, so "Hold
        // still" would contradict it.

        const problem = target && ["moving", "blurry"].includes(rawProblem)
            ? null
            : rawProblem;

        if (problem === undefined) {
            return undefined;
        }

        if (problem) {
            return PICTURE_TIPS[problem];
        }

        lookForObjects();

        const view = currentScene(now);

        if (!view) {
            return undefined;
        }

        const tip = framingTip(view, target);

        // A search or a look-up may have started the camera. The user is
        // then not trying to be in the picture.

        return tip === NO_PERSON && !startedByUser ? null : tip;

    }


    // Another feature is talking, or about to.

    function mustStayQuiet() {

        return window.VisionVoice.isBusy() ||
            window.VisionVoice.isProcessing() ||
            window.VisionApp.isAnalyzing() ||
            !!window.VisionApp.getActiveTask() ||
            window.VisionLocate.isAsking() ||
            window.VisionBeacon.isExamplePlaying();

    }


    function help(now) {

        if (now > helpUntil) {

            stopHelping();

            return;

        }

        const tip = findHelpTip(now);

        if (tip === undefined) {
            return;
        }

        const spoken = gate.next(tip, now, helpAloud && !mustStayQuiet());

        // The picture is good, so there is nothing more to say.

        if (gate.current() === null) {

            stopHelping();

            return;

        }

        if (gate.current()) {
            showTip(gate.current());
        }

        if (spoken) {
            speak(spoken);
        }

    }


    function startHelping(aloud) {

        helpUntil = performance.now() + HELP_LIMIT;

        helpAloud = aloud;

    }


    function stopHelping() {

        helpUntil = 0;

        showTip("");

    }


    function tick() {

        timer = null;

        if (!window.VisionApp.isCameraActive()) {

            endSession();

            return;

        }

        const now = performance.now();

        readPicture(now);

        if (waiting) {
            continueWaiting(now);
        } else if (helpUntil && !reporting && !document.hidden) {
            help(now);
        }

        schedule();

    }


    function schedule() {

        timer ??= setTimeout(tick, TICK);

    }


    function resetSession() {

        session++;

        firstFrameAt = 0;
        previousGrey = null;
        sharpnessHistory = [];

        problemSettler = createSettler();
        pictureProblem = undefined;
        rawProblem = undefined;

        scene = null;

        gate.restart();

    }


    function endSession() {

        resetSession();

        stopHelping();

        finishWaiting("cancelled");

    }


    // ======================================
    // THE START SENTENCE
    // ======================================

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    // Speaks one sentence about the picture. Says nothing if the camera
    // stops or the user has moved on to something else.

    async function report() {

        if (!tipsAreOn()) {

            speak("Camera started.");

            return;

        }

        const activeSession = session;

        const startedAt = performance.now();

        reporting = true;

        startedByUser = true;

        try {

            while (true) {

                await sleep(100);

                // Going to sleep or turning tips off ends the help.

                if (activeSession !== session || !helpUntil) {
                    return;
                }

                if (
                    getTarget() ||
                    window.VisionApp.isAnalyzing() ||
                    window.VisionApp.getActiveTask()
                ) {
                    return;
                }

                const now = performance.now();

                if (now - startedAt > REPORT_SPEECH_LIMIT) {
                    return;
                }

                if (pictureProblem === null) {
                    lookForObjects();
                }

                const known = pictureProblem ||
                    (pictureProblem === null && currentScene(now));

                const late = now - startedAt > REPORT_LIMIT;

                if ((known || late) && !window.VisionVoice.isBusy()) {

                    sayReport(now);

                    return;

                }

            }

        } finally {

            if (activeSession === session) {
                reporting = false;
            }

        }

    }


    function sayReport(now) {

        // No picture at all yet.

        if (pictureProblem === undefined) {

            speak("Camera on.");

            return;

        }

        const view = currentScene(now);

        const framing = pictureProblem ? null : framingTip(view, null);

        const tip = PICTURE_TIPS[pictureProblem] || framing;

        speak(describeStart({
            problem: pictureProblem,
            objects: view?.objects ?? null,
            facing: getFacing(),
            tip: framing
        }));

        if (tip) {

            gate.record(tip, now);

            showTip(tip);

        }

    }


    // ======================================
    // "CHECK MY CAMERA"
    // ======================================

    // "about" is "picture" or "person". Never turns the camera on.

    async function check(about = "picture") {

        if (!window.VisionApp.isCameraActive()) {

            speak("The camera is off. Say start camera to turn it on.");

            return;

        }

        const activeSession = session;

        const startedAt = performance.now();

        // Look again now, rather than use an older answer.

        problemSettler = createSettler();
        pictureProblem = undefined;

        scene = null;

        while (performance.now() - startedAt < REPORT_LIMIT) {

            if (
                pictureProblem ||
                (pictureProblem === null && currentScene(performance.now()))
            ) {
                break;
            }

            if (pictureProblem === null) {
                lookForObjects();
            }

            await sleep(100);

            if (activeSession !== session) {
                return;
            }

        }

        if (pictureProblem === undefined) {

            speak("I can't check the picture yet. Please try again in a moment.");

            return;

        }

        const now = performance.now();

        const aboutPerson = about === "person";

        const view = currentScene(now);

        const target = aboutPerson ? null : getTarget();

        // Asked about the user, so a bottle at the edge does not matter.

        const framing = pictureProblem ? null : framingTip(
            aboutPerson && view?.objects
                ? { ...view, objects: view.objects.filter(isPerson) }
                : view,
            target
        );

        const describe = aboutPerson ? describePerson : describePicture;

        speak(describe({
            problem: pictureProblem,
            objects: view?.objects ?? null,
            facing: getFacing(),
            tip: framing,
            target
        }));

        const tip = PICTURE_TIPS[pictureProblem] || framing;

        if (tip) {

            // Keep the text up to date until the picture is good. The gate
            // must forget an earlier good picture, or it stops at once.

            if (!helpUntil) {

                gate.restart();

                startHelping(false);

            }

            gate.record(tip, now);

            showTip(tip);

        }

    }


    // ======================================
    // WAITING FOR A GOOD PICTURE
    // ======================================

    // Resolves to "good", "timeout", "cancelled", or "off" when the user has
    // turned tips off. Aborting the signal cancels it.

    function waitForGoodPicture({
        task, timeout = 8000, signal
    } = {}) {

        finishWaiting("cancelled");

        if (signal?.aborted || !window.VisionApp.isCameraActive()) {
            return Promise.resolve("cancelled");
        }

        if (!tipsAreOn()) {
            return Promise.resolve("off");
        }

        gate.restart();

        return new Promise(resolve => {

            const wait = waiting = {
                task,
                resolve,
                deadline: performance.now() + timeout
            };

            signal?.addEventListener("abort", () => {

                if (waiting === wait) {
                    finishWaiting("cancelled");
                }

            }, { once: true });

            // Often the picture is good already.

            if (pictureProblem === null && rawProblem === null) {
                finishWaiting("good");
            }

        });

    }


    function continueWaiting(now) {

        if (pictureProblem === null && rawProblem === null) {

            finishWaiting("good");

            return;

        }

        const busy = window.VisionVoice.isBusy();

        if (now >= waiting.deadline) {

            // Let a tip end first, but not for long.

            if (!busy || now > waiting.deadline + 2000) {

                if (!busy) {
                    speak(TROUBLE);
                }

                finishWaiting("timeout");

            }

            return;

        }

        if (rawProblem === undefined) {
            return;
        }

        const spoken = gate.next(
            PICTURE_TIPS[rawProblem] ?? null,
            now,
            !busy && waiting.deadline - now > 2500
        );

        showTip(gate.current());

        if (spoken) {
            speak(spoken);
        }

    }


    function finishWaiting(result) {

        if (!waiting) {
            return;
        }

        const { resolve } = waiting;

        waiting = null;

        showTip("");

        resolve(result);

    }


    // ======================================
    // PAGE EVENTS
    // ======================================

    document.addEventListener("visionvoice:camera-started", () => {

        endSession();

        reporting = false;
        startedByUser = false;

        if (tipsAreOn()) {
            startHelping(true);
        }

        schedule();

    });


    // Everything known about left and right is now the wrong way round.

    document.addEventListener("visionvoice:camera-facing", () => {

        scene = null;

        gate.restart();

    });


    document.addEventListener("visionvoice:cameraTips", () => {

        if (!tipsAreOn()) {

            stopHelping();

            finishWaiting("off");

        }

    });


    // Only a change counts. A camera started while voice is asleep still
    // gets tips.

    let voiceAsleep = false;

    document.addEventListener("visionvoice:voice-state", event => {

        if (event.detail.asleep && !voiceAsleep) {
            stopHelping();
        }

        voiceAsleep = event.detail.asleep;

    });


    // ======================================
    // PUBLIC INTERFACE
    // ======================================

    window.VisionCoach = {

        report,

        check,

        waitForGoodPicture,

        rules: {
            PICTURE_TIPS,
            measure,
            findPictureProblem,
            getCutOffSides,
            findFramingProblem,
            describeStart,
            describePicture,
            describePerson,
            createTipGate
        }

    };

})();
