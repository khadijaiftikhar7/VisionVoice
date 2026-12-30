
/* ==========================================
   VISIONVOICE — COMPARE TWO ITEMS

   Compares two things held up side by side, and names the
   colour of one thing. Everything runs in the browser, with
   the network and object detection off. colours.js decides;
   this file handles the camera, the squares and the speech.
========================================== */

(() => {

    const cameraPreview = document.getElementById("cameraPreview");

    const matchBtn = document.getElementById("matchBtn");

    const matchLabel = document.getElementById("matchLabel");

    const colourBtn = document.getElementById("colourBtn");

    const matchStatus = document.getElementById("matchStatus");

    // Wide enough for stripes, small enough to compare several times a
    // second.
    const PICTURE_WIDTH = 200;

    const PICTURES = 5;

    const TICK = 200;

    // While one item is swapped for another, say nothing for this long.
    const SWAP_TIME = 5000;

    // Stops by itself when nobody has shown anything new for this long.
    const IDLE_LIMIT = 3 * 60000;

    // A main colour that moves this far is another item.
    const NEW_ITEM = 8;

    // Two pictures of items held still differ by less than this.
    const STILL = 4;

    const HOW =
        "Hold one item in each hand, side by side, in front of your face.";

    const AGAIN =
        " To try another, keep the first item in your left hand and swap the other.";

    const canvas = document.createElement("canvas");

    let controller = null;

    // "match" or "colour" while one of them runs.
    let task = null;

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    function isMirrored() {

        return document.documentElement.dataset.cameraFacing === "user";

    }


    // ======================================
    // PICTURES
    // ======================================

    // A small copy of the camera picture, not flipped: { pixels, width,
    // height, light, problem }.

    function takePicture(sharpest) {

        const video = document.getElementById("cameraVideo");

        if (!video?.videoWidth) {
            return null;
        }

        const width = PICTURE_WIDTH;

        const height =
            Math.round(width * video.videoHeight / video.videoWidth);

        canvas.width = width;
        canvas.height = height;

        const context =
            canvas.getContext("2d", { willReadFrequently: true });

        context.drawImage(video, 0, 0, width, height);

        const pixels = context.getImageData(0, 0, width, height).data;

        const grey = new Uint8Array(width * height);

        for (let i = 0; i < grey.length; i++) {

            grey[i] =
                pixels[i * 4] * 0.299 +
                pixels[i * 4 + 1] * 0.587 +
                pixels[i * 4 + 2] * 0.114;

        }

        const reading = window.VisionCoach.rules.measure(grey, width);

        return {
            pixels, width, height,
            light: reading.brightness,
            sharpness: reading.sharpness,
            problem: window.VisionCoach.rules.findPictureProblem(
                reading, sharpest
            )
        };

    }


    // ======================================
    // THE SQUARES ON THE PICTURE
    // ======================================

    // The camera code empties the preview when it stops, which also removes
    // these.

    let guide = null;

    function showGuide(squares, width, height) {

        guide?.remove();

        guide = document.createElement("div");

        guide.className = "match-guide";
        guide.setAttribute("aria-hidden", "true");

        squares.forEach(({ x, y, size }) => {

            const square = document.createElement("span");

            square.style.left = `${x / width * 100}%`;
            square.style.top = `${y / height * 100}%`;
            square.style.width = `${size / width * 100}%`;
            square.style.height = `${size / height * 100}%`;

            guide.append(square);

        });

        cameraPreview.append(guide);

    }


    // ======================================
    // STARTING AND STOPPING
    // ======================================

    async function start(kind, run) {

        window.VisionApp.stopTasks();

        window.VisionLocate.dismiss();

        // The finder would talk at the same time.

        if (window.VisionFinder.isSearching()) {
            window.VisionFinder.stop(false);
        }

        const request = controller = new AbortController();

        task = kind;

        updateButtons();

        try {

            if (
                !window.VisionApp.isCameraActive() &&
                !await window.VisionApp.startCamera()
            ) {
                return;
            }

            request.signal.throwIfAborted();

            await run(request.signal);

        } catch (error) {

            if (!request.signal.aborted) {

                console.error("Matching error:", error);

                show("That did not work. Please try again.");

                speak("That did not work. Please try again.");

            }

        } finally {

            if (controller === request) {
                finish();
            }

        }

    }


    function finish() {

        controller = null;
        task = null;

        guide?.remove();
        guide = null;

        updateButtons();

    }


    function dismiss() {

        controller?.abort();

        finish();

    }


    function cancel() {

        if (!controller) {
            return;
        }

        const message = task === "match" ? "Matching stopped." : "Cancelled.";

        dismiss();

        show(message);

        speak(message);

    }


    function updateButtons() {

        setText(
            matchLabel,
            task === "match" ? "Stop comparing" : "Compare items"
        );

    }


    function show(text) {

        setText(matchStatus, text);

    }


    // ======================================
    // COMPARING TWO ITEMS
    // ======================================

    const getMain = item => item.colours[0].lab;

    // How far both items are from another pair, by their main colours.

    function howDifferent(pair, other) {

        return Math.max(...["left", "right"].map(side =>
            window.VisionColours.difference(
                getMain(pair[side]), getMain(other[side])
            )
        ));

    }


    async function compare(signal) {

        show(HOW);

        speak(HOW);

        const gate = () => window.VisionCoach.rules.createTipGate();

        let tips = gate();

        let sharpest = 0;

        // Pictures of the pair that is being looked at.
        let pictures = [];

        // The pair that has been answered, until it is taken away.
        let answered = null;
        let answers = 0;
        let changes = 0;
        let changedAt = 0;

        let lastNews = Date.now();

        while (!signal.aborted) {

            await sleep(TICK);

            signal.throwIfAborted();

            const picture = document.hidden ? null : takePicture(sharpest);

            if (!picture) {
                continue;
            }

            if (!guide?.isConnected) {

                showGuide(
                    window.VisionColours.getSquares(
                        picture.width, picture.height
                    ),
                    picture.width, picture.height
                );

            }

            sharpest = Math.max(sharpest * 0.98, picture.sharpness);

            const pair = window.VisionColours.analysePair(
                picture.pixels, picture.width, picture.height, isMirrored()
            );

            pair.light = picture.light;

            // Dim light is not a problem here: the answer is then "not
            // sure", which says what to do about it.

            const blocked =
                ["covered", "bright", "blurry"].includes(picture.problem);

            const problem = blocked
                ? window.VisionCoach.rules.PICTURE_TIPS[picture.problem]
                : pair.problem;

            const now = Date.now();

            if (answered) {

                // Wait until something else is held up.

                const changed = problem ||
                    howDifferent(pair, answered) > NEW_ITEM;

                changes = changed ? changes + 1 : 0;

                if (changes < 3) {

                    if (now - lastNews > IDLE_LIMIT) {

                        show("Matching stopped.");

                        speak("I have stopped matching.");

                        return;

                    }

                    continue;

                }

                answered = null;
                pictures = [];
                changedAt = now;
                tips = gate();

            }

            if (problem) {

                pictures = [];

                const quiet = window.VisionVoice.isBusy() ||
                    now - changedAt < SWAP_TIME;

                const tip = tips.next(problem, now, !quiet);

                if (tip) {
                    show(tip);
                    speak(tip);
                }

                if (now - lastNews > IDLE_LIMIT) {

                    show("Matching stopped.");

                    speak("I have stopped matching.");

                    return;

                }

                continue;

            }

            tips.next(null, now, false);

            // Held still long enough?

            if (pictures.length && howDifferent(pair, pictures.at(-1)) > STILL) {
                pictures = [];
            }

            pictures.push(pair);

            if (pictures.length < PICTURES || window.VisionVoice.isBusy()) {

                pictures = pictures.slice(-PICTURES);

                continue;

            }

            const result = window.VisionColours.settleResults(pictures.map(
                ({ left, right, light }) =>
                    window.VisionColours.compareItems(left, right, light)
            ));

            const text = window.VisionColours.describeResult(
                result, pair.left, pair.right
            );

            show(text);

            speak(answers ? text : text + AGAIN);

            answered = pair;
            answers++;
            changes = 0;
            lastNews = now;

        }

    }


    // ======================================
    // ASKING GEMINI WHICH IS WHICH
    // ======================================

    // Gemini finds the items wherever they are held, which a person who
    // can't see the picture needs. Without it, the check above still works.

    async function identify(signal) {

        const how = "Hold the items up. Keep still.";

        show(how);

        speak(how);

        const deadline = Date.now() + 4000;

        while (window.VisionVoice.isBusy() && Date.now() < deadline) {

            await sleep(100);

            signal.throwIfAborted();

        }

        await sleep(600);

        signal.throwIfAborted();

        let result = null;

        try {

            const response = await fetch("/compare", {

                method: "POST",

                headers: { "Content-Type": "application/json" },

                signal,

                body: JSON.stringify({
                    image: window.VisionApp.captureScene(),
                    facing: document.documentElement.dataset.cameraFacing
                })

            });

            if (response.ok) {
                result = await response.json();
            }

        } catch (error) {

            signal.throwIfAborted();

            console.warn("Compare request failed:", error);

        }

        if (!result?.speech) {

            speak("I can't reach Gemini, so I will compare on this computer.");

            await sleep(3500);

            signal.throwIfAborted();

            await compare(signal);

            return;

        }

        show(result.speech);

        speak(result.speech);

    }


    // ======================================
    // NAMING ONE COLOUR
    // ======================================

    // Null without internet or without an answer.

    async function askColour(signal) {

        if (!navigator.onLine) {
            return null;
        }

        try {

            const { speech } = await window.VisionShot.post("/colour", {
                image: window.VisionShot.capture(768)
            }, signal);

            return speech || null;

        } catch (error) {

            signal.throwIfAborted();

            console.warn("Colour request failed:", error);

            return null;

        }

    }


    // In a dim room every colour measures as a dark grey. The brightest
    // part of the picture is taken to be near white, and the rest is
    // brightened to match.

    function brighten(pixels, whole) {

        const levels = [];

        for (let i = 0; i < whole.length; i += 4 * 37) {
            levels.push(Math.max(whole[i], whole[i + 1], whole[i + 2]));
        }

        levels.sort((a, b) => a - b);

        const top = levels[Math.floor(levels.length * 0.95)];

        const gain = Math.min(2.2, Math.max(1, 225 / Math.max(top, 1)));

        for (let i = 0; i < pixels.length; i += 4) {
            pixels[i] *= gain;
            pixels[i + 1] *= gain;
            pixels[i + 2] *= gain;
        }

    }

    async function nameColour(signal) {

        const how = isMirrored()
            ? "Hold it in front of your face."
            : "Point your phone at it, one hand away.";

        show(how);

        speak(how);

        const deadline = Date.now() + 6000;

        while (window.VisionVoice.isBusy() && Date.now() < deadline) {

            await sleep(100);

            signal.throwIfAborted();

        }

        await sleep(700);

        signal.throwIfAborted();

        await window.VisionCoach.waitForGoodPicture({ task: "colour", signal });

        signal.throwIfAborted();

        // Gemini names it far better, above all in poor light.

        const named = await askColour(signal);

        if (named) {

            show(named);

            speak(named);

            return;

        }

        const picture = takePicture(0);

        if (!picture) {
            throw new Error("No picture.");
        }

        // The middle of the picture.

        const { width, height, light } = picture;

        const size = Math.floor(Math.min(width, height) * 0.4);

        const x = Math.round((width - size) / 2);
        const y = Math.round((height - size) / 2);

        showGuide([{ x, y, size }], width, height);

        const context = canvas.getContext("2d");

        const pixels = context.getImageData(x, y, size, size).data;

        brighten(pixels, context.getImageData(0, 0, width, height).data);

        const text = window.VisionColours.describeColour(pixels, size, light);

        show(text);

        speak(text);

        // The square stays long enough to see what was measured.

        await sleep(1500);

    }


    // ======================================
    // BUTTONS
    // ======================================

    const startMatching = () => start("match", identify);

    const startColour = () => start("colour", nameColour);

    matchBtn.addEventListener("click", () => {

        if (task === "match") {
            cancel();
        } else {
            startMatching();
        }

    });

    colourBtn.addEventListener("click", startColour);

    window.addEventListener("pagehide", dismiss);

    document.addEventListener("visionvoice:voice-state", event => {

        if (event.detail.asleep && task === "match") {

            dismiss();

            show("Matching stopped.");

        }

    });


    window.VisionMatch = {

        start: startMatching,

        nameColour: startColour,

        cancel,

        dismiss,

        isBusy() {
            return !!controller;
        }

    };

})();
