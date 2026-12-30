
/* ==========================================
   VISIONVOICE — AIMING HELP

   Its job: when the user wants something read,
   say how to move until all the writing is in
   view and still, then let the picture be taken.

   Runs in the browser and sends nothing. It only
   looks for the many sharp edges that writing
   has, so it can be fooled by a busy background.
   It therefore never holds the picture back for
   long.
========================================== */

(() => {

    const WIDTH = 480;

    // The picture is judged in squares of this many pixels.
    const CELL = 12;

    // A change in brightness this large, between neighbours, is an edge.
    const EDGE = 30;

    // Writing in fewer squares than this may be noise.
    const LEAST_CELLS = 6;

    // Writing that spans less than this part of the view is too far away.
    const SMALL = 0.3;

    // Pictures that differ by less than this, on average, are still.
    const STILL = 6;

    const TICK = 500;

    // The picture is taken by now, however it looks.
    const LIMIT = 14000;

    const REPEAT = 4500;

    let takeNow = false;

    let busy = false;


    // ======================================
    // LOOKING AT ONE PICTURE
    // ======================================

    // Writing has several edges close together along a line. The edge of a
    // table or a door has only one.

    function isWriting(grey, width, left, top) {

        let rows = 0;

        for (let y = top; y < top + CELL; y++) {

            let edges = 0;

            for (let x = left; x < left + CELL - 1; x++) {

                const at = y * width + x;

                if (Math.abs(grey[at + 1] - grey[at]) > EDGE) {
                    edges++;
                }

            }

            if (edges >= 2) {
                rows++;
            }

        }

        return rows >= 3;

    }


    // { state, sides }: "none", "cut", "far" or "good". "sides" are the
    // sides of the picture where writing runs out of view.

    function judge(grey, width) {

        const cols = Math.floor(width / CELL);

        const rows = Math.floor(grey.length / width / CELL);

        const found = [];

        for (let row = 0; row < rows; row++) {

            for (let col = 0; col < cols; col++) {

                if (isWriting(grey, width, col * CELL, row * CELL)) {
                    found.push([col, row]);
                }

            }

        }

        // A square on its own is noise.

        const cells = found.filter(([col, row]) => found.some(
            ([c, r]) => (c !== col || r !== row) &&
                Math.abs(c - col) <= 1 && Math.abs(r - row) <= 1
        ));

        if (cells.length < LEAST_CELLS) {
            return { state: "none", sides: [] };
        }

        const across = cells.map(([col]) => col);

        const down = cells.map(([, row]) => row);

        const [x0, x1] = [Math.min(...across), Math.max(...across)];

        const [y0, y1] = [Math.min(...down), Math.max(...down)];

        const sides = [
            x0 === 0 && "left",
            x1 === cols - 1 && "right",
            y0 === 0 && "top",
            y1 === rows - 1 && "bottom"
        ].filter(Boolean);

        if (sides.length) {
            return { state: "cut", sides };
        }

        const small =
            (x1 - x0 + 1) / cols < SMALL && (y1 - y0 + 1) / rows < SMALL;

        return { state: small ? "far" : "good", sides };

    }


    // ======================================
    // WHAT TO SAY
    // ======================================

    // "facing" is "user" when the camera points at them: then they move the
    // thing. Otherwise they move the camera.

    function advise({ state, sides }, facing) {

        const atUser = facing === "user";

        if (state === "none") {
            return atUser
                ? "I can't see writing yet. Hold it in front of your face."
                : "I can't see writing yet. Move your phone slowly.";
        }

        if (state === "far") {
            return atUser
                ? "Move it forward, towards the screen."
                : "Move your phone closer.";
        }

        if (state === "good") {
            return "Hold it there.";
        }

        const has = side => sides.includes(side);

        if ((has("left") && has("right")) || (has("top") && has("bottom"))) {
            return atUser
                ? "Bring it back, towards you."
                : "Lift your phone further away.";
        }

        const [side] = sides;

        if (!atUser) {
            return `Move your phone ${
                { top: "up", bottom: "down" }[side] ?? side
            }.`;
        }

        // The thing moves away from the side it runs off. The picture's
        // left is the user's right.

        return `Move it ${
            { left: "left", right: "right", top: "down", bottom: "up" }[side]
        }.`;

    }


    // ======================================
    // GUIDING
    // ======================================

    function grab(canvas) {

        const video = document.getElementById("cameraVideo");

        canvas.width = WIDTH;

        canvas.height =
            Math.round(WIDTH * video.videoHeight / video.videoWidth);

        const context =
            canvas.getContext("2d", { willReadFrequently: true });

        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        const { data } =
            context.getImageData(0, 0, canvas.width, canvas.height);

        return Uint8Array.from(
            { length: data.length / 4 }, (_, i) => data[i * 4 + 1]
        );

    }


    // Resolves "good", "now" or "timeout". "off" when camera tips are off.

    async function guide(signal) {

        if (document.documentElement.dataset.cameraTips === "off") {
            return "off";
        }

        const canvas = document.createElement("canvas");

        const started = Date.now();

        let previous = null;
        let good = 0;
        let said = "";
        let saidAt = 0;

        takeNow = false;

        busy = true;

        try {

            while (Date.now() - started < LIMIT) {

                signal?.throwIfAborted();

                if (takeNow) {
                    return "now";
                }

                const grey = grab(canvas);

                const view = judge(grey, WIDTH);

                const still = previous?.length === grey.length &&
                    grey.reduce(
                        (sum, value, i) => sum + Math.abs(value - previous[i]),
                        0
                    ) / grey.length < STILL;

                previous = grey;

                good = view.state === "good" && still ? good + 1 : 0;

                window.VisionAssist?.sound(
                    view.state === "good" ? "near" : "away"
                );

                if (good >= 2) {
                    return "good";
                }

                const words = advise(
                    view, document.documentElement.dataset.cameraFacing
                );

                const due = words !== said || Date.now() - saidAt > REPEAT;

                if (view.state !== "good" && due &&
                    !window.VisionVoice.isBusy()) {

                    speak(words);

                    said = words;

                    saidAt = Date.now();

                }

                await window.VisionShot.sleep(TICK);

            }

            return "timeout";

        } finally {

            busy = false;

        }

    }


    window.VisionAim = {

        guide,

        judge,

        advise,

        takeNow() {

            if (busy) {
                takeNow = true;
            } else {
                speak("I am not aiming at anything now. Say read this.");
            }

        }

    };

})();
