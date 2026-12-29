
/* ==========================================
   VISIONVOICE — ROUGH DISTANCES

   distance = real size × focal length ÷ size in the picture

   It knows only the usual size of a bottle or a phone, so
   the answer is a rough band and never a number. It says
   nothing about whether a path is clear.
========================================== */

(() => {

    // Most cameras see about this wide an angle, in degrees.
    const VIEW_ANGLE = 70;

    // The focal length as a part of the picture's longer side.
    const USUAL_FOCAL = 0.5 / Math.tan(VIEW_ANGLE / 2 * Math.PI / 180);

    // The end of each band in centimetres.
    const BANDS = [
        { name: "near", end: 60 },
        { name: "metre", end: 140 },
        { name: "steps", end: 300 },
        { name: "far", end: Infinity }
    ];

    // How far past the end of a band a distance must go to leave it.
    const BAND_MARGIN = 0.1;

    const WORDS = {

        environment: {
            near: "within reach",
            metre: "about a metre away",
            steps: "a few steps away",
            far: "far away"
        },

        // The camera is not where the user is, so nothing is "within reach".

        user: {
            near: "close to the camera",
            metre: "about a metre from the camera",
            steps: "a few steps from the camera",
            far: "far from the camera"
        }

    };

    // A box this close to the edge may be cut off, as a part of the picture.
    const EDGE = 0.01;

    const HISTORY = 5;
    const NEEDED = 3;

    // Two objects must differ at least this much to say which is closer.
    const CLEARLY_CLOSER = 1.25;


    // ======================================
    // PURE RULES, TESTED IN tests/test-distance.js
    // ======================================

    function isCutOff([x, y, width, height], frameWidth, frameHeight) {

        return x <= frameWidth * EDGE ||
            y <= frameHeight * EDGE ||
            x + width >= frameWidth * (1 - EDGE) ||
            y + height >= frameHeight * (1 - EDGE);

    }


    // The size of a box in the way the object's real size was measured.

    function measureBox([, , width, height], kind) {

        return {

            height,

            longest: Math.max(width, height),

            // A pen lying at an angle reaches from corner to corner.

            length: Math.hypot(width, height)

        }[kind];

    }


    // { distance, low, high } in centimetres, or null when it can't be
    // judged. "low" and "high" are for the smallest and largest likely size.

    function estimate(object, frameWidth, frameHeight, focal = USUAL_FOCAL) {

        const size = window.VisionObjects.getSize(object.label);

        if (!size || isCutOff(object.bbox, frameWidth, frameHeight)) {
            return null;
        }

        const pixels = measureBox(object.bbox, size.kind);

        const scale = focal * Math.max(frameWidth, frameHeight) / pixels;

        return {
            distance: size.usual * scale,
            low: size.smallest * scale,
            high: size.largest * scale
        };

    }


    // Stays in the current band until the distance has clearly left it.

    function getBand(distance, current = null) {

        const index = BANDS.findIndex(band => band.name === current);

        if (index >= 0) {

            const start = index ? BANDS[index - 1].end : 0;

            if (
                distance >= start * (1 - BAND_MARGIN) &&
                distance <= BANDS[index].end * (1 + BAND_MARGIN)
            ) {
                return current;
            }

        }

        return BANDS.find(band => distance < band.end).name;

    }


    // Takes the middle one of the last five estimates, so that one bad box
    // changes nothing. Give it every result, including null.

    function createTracker() {

        let history = [];
        let band = null;

        return {

            add(value) {

                // A cut-off object starts again.

                if (!value) {
                    history = [];
                    band = null;
                    return null;
                }

                history = [...history, value].slice(-HISTORY);

                return this.get();

            },

            get() {

                if (history.length < NEEDED) {
                    return null;
                }

                const middle = [...history].sort(
                    (a, b) => a.distance - b.distance
                )[Math.floor(history.length / 2)];

                band = getBand(middle.distance, band);

                return { ...middle, band };

            }

        };

    }


    function describeBand(band, facing) {

        return (WORDS[facing] ?? WORDS.environment)[band];

    }


    // "first", "second", or null when the estimates are too much alike.

    function compare(first, second) {

        const [near, far] = first.distance <= second.distance
            ? [first, second]
            : [second, first];

        const shared = Math.min(near.high, far.high) - far.low;

        const shorter = Math.min(near.high - near.low, far.high - far.low);

        if (
            far.distance < near.distance * CLEARLY_CLOSER ||
            shared > shorter / 2
        ) {
            return null;
        }

        return near === first ? "first" : "second";

    }


    // The focal length from an object of known size at a known distance.

    function calibrate(pixels, size, distance, frameWidth, frameHeight) {

        return pixels * distance / size / Math.max(frameWidth, frameHeight);

    }


    // ======================================
    // LIVE ESTIMATES
    // ======================================

    // One for each kind of object. With two cups, the one that looks larger.

    let trackers = new Map();

    let frame = null;


    function getFacing() {

        return document.documentElement.dataset.cameraFacing;

    }


    // Calibration is kept for each camera, by the browser's own id for it.

    function getCameraKey() {

        const video = document.getElementById("cameraVideo");

        const id = video?.srcObject?.getVideoTracks()[0]
            ?.getSettings?.().deviceId;

        return `visionvoice-focal-${id || "camera"}`;

    }


    function getFocal() {

        try {

            const saved = Number(localStorage.getItem(getCameraKey()));

            return saved > 0 ? saved : USUAL_FOCAL;

        } catch {

            return USUAL_FOCAL;

        }

    }


    // For the finder, which follows one object among several.

    function estimateNow(object) {

        return frame &&
            estimate(object, frame.width, frame.height, frame.focal);

    }


    // This file comes before finder.js on the page, so the finder always
    // reads the newest picture.

    document.addEventListener("visionvoice:detections", event => {

        const { objects, width, height } = event.detail;

        if (!width) {
            return;
        }

        frame = { objects, width, height, focal: getFocal() };

        const next = new Map();

        objects.forEach(object => {

            if (!next.has(object.label)) {

                const tracker =
                    trackers.get(object.label) ?? createTracker();

                tracker.add(estimateNow(object));

                next.set(object.label, tracker);

            }

        });

        trackers = next;

        showReadings();

    });

    function reset() {

        trackers = new Map();
        frame = null;

    }

    document.addEventListener("visionvoice:ar-stopped", reset);

    document.addEventListener("visionvoice:camera-facing", reset);


    // { distance, low, high, band }, or null.

    function getDistance(label) {

        return trackers.get(label)?.get() ?? null;

    }


    // ======================================
    // SPOKEN ANSWERS
    // ======================================

    function describeDistance(object) {

        const verb = window.VisionObjects.isPlural(object.name) ? "are" : "is";

        const found = getDistance(object.label);

        if (found) {

            return `The ${object.name} ${verb} ` +
                `${describeBand(found.band, getFacing())}, ` +
                `${object.position}.`;

        }

        if (!window.VisionObjects.getSize(object.label)) {

            return `I can't judge how far the ${object.name} ${verb}, ` +
                "because I don't know its size. " +
                `It is in the camera view, ${object.position}.`;

        }

        if (frame && isCutOff(object.bbox, frame.width, frame.height)) {

            return `I can't tell how far the ${object.name} ${verb}, ` +
                "because part of it is outside the picture.";

        }

        return `I can't tell how far the ${object.name} ${verb} yet. ` +
            "Hold the camera still and ask again.";

    }


    function describeClosest(objects) {

        const judged = objects

            .filter((object, index) =>
                objects.findIndex(({ label }) => label === object.label) === index
            )

            .map(object => ({ object, found: getDistance(object.label) }))

            .filter(({ found }) => found)

            .sort((a, b) => a.found.distance - b.found.distance);

        if (!judged.length) {

            return objects.length
                ? "I can't judge the distance of anything I can see now."
                : "I can't see anything I know now.";

        }

        const [first, second] = judged;

        const place = describeBand(first.found.band, getFacing());

        if (second && !compare(first.found, second.found)) {

            return `The ${first.object.name} and the ${second.object.name} ` +
                "look closest. I can't tell which is closer.";

        }

        // Some things in view may be closer, but have no usual size.

        const among = judged.length < objects.length
            ? "Of the things I can judge, the"
            : "The";

        return `${among} ${first.object.name} looks closest, ` +
            `${place}, ${first.object.position}.`;

    }


    function describeCloser(first, second) {

        const [a, b] = [first, second].map(object => getDistance(object.label));

        const missing = !a ? first : !b ? second : null;

        if (missing) {
            return `I can't judge how far the ${missing.name} is, so I can't compare them.`;
        }

        const closer = compare(a, b);

        if (!closer) {
            return "I can't tell. They look about the same distance away.";
        }

        return `The ${(closer === "first" ? first : second).name} looks closer.`;

    }


    // ======================================
    // DEVELOPMENT ONLY
    // ======================================

    const readings = document.getElementById?.("distanceReadings");

    const calibrateBtn = document.getElementById?.("calibrateBtn");


    function showReadings() {

        if (!readings) {
            return;
        }

        const list = [...trackers]
            .map(([label, tracker]) => [label, tracker.get()])
            .filter(([, found]) => found)
            .map(([label, { distance, low, high }]) =>
                `${label} ${Math.round(distance)} cm ` +
                `(${Math.round(low)} to ${Math.round(high)})`
            );

        setText(
            readings,
            `Development only. Focal length ${frame.focal.toFixed(2)}` +
            `${frame.focal === USUAL_FOCAL ? ", not calibrated" : ""}. ` +
            (list.join(", ") || "No distances yet.")
        );

    }


    calibrateBtn?.addEventListener("click", () => {

        const message = document.getElementById("calibrateMessage");

        const size =
            Number(document.getElementById("calibrateSize").value);

        const object = frame?.objects.find(({ label, bbox }) =>
            window.VisionObjects.getSize(label) &&
            !isCutOff(bbox, frame.width, frame.height)
        );

        if (!(size > 0) || !object) {

            setText(
                message,
                "Enable AR, put a bottle or a cup one metre from the camera " +
                "and type its real height."
            );

            return;

        }

        const { kind } = window.VisionObjects.getSize(object.label);

        const focal = calibrate(
            measureBox(object.bbox, kind),
            size, 100, frame.width, frame.height
        );

        try {
            localStorage.setItem(getCameraKey(), focal);
        } catch {
            // It could not be saved, so nothing changes.
        }

        setText(
            message,
            `Saved for this camera, using the ${object.name}: ` +
            `${focal.toFixed(2)}. The usual value is ` +
            `${USUAL_FOCAL.toFixed(2)}.`
        );

    });

    document.getElementById?.("calibrateResetBtn")
        ?.addEventListener("click", () => {

            try {
                localStorage.removeItem(getCameraKey());
            } catch {
                // There is nothing to remove.
            }

            setText(
                document.getElementById("calibrateMessage"),
                "Back to the usual value."
            );

        });


    window.VisionDistance = {

        createTracker,

        estimateNow,

        getDistance,

        getFocal,

        describeBand: band => describeBand(band, getFacing()),

        describeDistance,

        describeClosest,

        describeCloser,

        rules: {
            USUAL_FOCAL,
            estimate,
            getBand,
            createTracker,
            describeBand,
            compare,
            calibrate
        }

    };

})();
