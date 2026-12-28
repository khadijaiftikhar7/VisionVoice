/* ==========================================
   VISIONVOICE: LANDING PAGE
   The hero runs the app's own spatial.js on a
   made-up detection box. No camera, no microphone.
========================================== */

(() => {

    const hero = document.querySelector(".hero");
    const canvas = document.getElementById("heroCanvas");
    const headline = document.getElementById("heroTitle");
    const controls = document.getElementById("heroControls");
    const buttons = [...controls.querySelectorAll("button")];
    const sentence = document.getElementById("heroSentence");
    const live = document.getElementById("heroLive");
    const hearBtn = document.getElementById("hearBtn");

    const context = canvas.getContext("2d");

    const reducedMotion =
        window.matchMedia("(prefers-reduced-motion: reduce)");

    const LEFT = 0;
    const CENTRE = 1;
    const RIGHT = 2;


    // ======================================
    // THE DRAWING
    // ======================================

    // Square frames from the bottle outwards. "size" is relative to the
    // target frame. "pull" is how far a frame travels with the bottle and
    // "speed" how quickly, so the outer ones trail like a sound wave.
    // "top" is the space above it, so the frames open out downwards and
    // leave the bottle clear of the headline. "gaps" are [position, length]
    // along the four sides, 0 to 4.

    const FRAMES = [
        { size: 1.00, top: 0.60, pull: 1.00, speed: 8.0, gaps: [[0.30, 0.34], [1.55, 0.30], [2.62, 0.36], [3.45, 0.26]] },
        { size: 1.27, top: 0.37, pull: 0.90, speed: 6.4, line: 7, gaps: [[0.62, 0.30], [1.20, 0.42], [2.35, 0.30], [3.60, 0.46]] },
        { size: 1.53, top: 0.23, pull: 0.78, speed: 5.2, line: 3, gaps: [[0.12, 0.50], [1.70, 0.34], [2.15, 0.44], [3.25, 0.40]] },
        { size: 1.77, top: 0.12, pull: 0.66, speed: 4.3, line: 2, gaps: [[0.48, 0.62], [1.35, 0.50], [2.70, 0.44], [3.10, 0.36]] },
        { size: 1.98, top: 0.03, pull: 0.55, speed: 3.6, line: 1, gaps: [[0.20, 0.40], [1.05, 0.70], [2.45, 0.66], [3.55, 0.60]] }
    ];

    // Half the outline of a bottle: [height, radius], top to bottom.

    const PROFILE = [
        [0.00, 0.105], [0.07, 0.105], [0.075, 0.125], [0.10, 0.125],
        [0.105, 0.095], [0.18, 0.10], [0.24, 0.14], [0.30, 0.20],
        [0.36, 0.235], [0.44, 0.24], [0.54, 0.222], [0.62, 0.222],
        [0.72, 0.24], [0.88, 0.24], [0.95, 0.23], [1.00, 0.205]
    ];

    const TILT = 0.26;
    const MERIDIANS = 16;

    let width = 0;
    let height = 0;
    let zone = { left: 0, width: 1 };
    let radius = 1;
    let centreY = 0;

    // Places the drawing must stay out of, see measureHeadline().
    let clearAreas = [];

    let position = CENTRE;

    // Current offset of each moving part, in pixels.
    let bottleX = 0;
    let frameX = FRAMES.map(() => 0);

    // 1 is wide open, 0 is closed.
    let openness = FRAMES.map(() => 0);

    let colors = {};
    let grain = null;

    let frameRequest = 0;
    let lastTime = 0;
    let onScreen = true;


    function thirdCentre(index) {

        return zone.left + zone.width * (index + 0.5) / 3;

    }


    function frameTarget(index) {

        const middle = thirdCentre(CENTRE);

        return middle +
            (thirdCentre(position) - middle) * FRAMES[index].pull;

    }


    function frameCentre(index) {

        return radius * (FRAMES[index].top + FRAMES[index].size);

    }


    function readColors() {

        const style = getComputedStyle(document.documentElement);

        const read = name => style.getPropertyValue(name).trim();

        colors = {
            line: read("--text"),
            signal: read("--signal"),
            ink: read("--on-signal"),
            background: read("--bg")
        };

        // Light grain, used only inside the pink frame.

        const tile = document.createElement("canvas");

        tile.width = tile.height = 96;

        const tileContext = tile.getContext("2d");

        tileContext.fillStyle = colors.ink;

        for (let i = 0; i < 900; i++) {

            tileContext.globalAlpha = 0.10 + Math.random() * 0.22;

            tileContext.fillRect(
                Math.floor(Math.random() * 96),
                Math.floor(Math.random() * 96),
                1,
                1
            );

        }

        grain = context.createPattern(tile, "repeat");

    }


    function measure() {

        const box = canvas.getBoundingClientRect();
        const row = controls.getBoundingClientRect();

        const ratio = Math.min(window.devicePixelRatio || 1, 2);

        width = box.width;
        height = box.height;

        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);

        context.setTransform(ratio, 0, 0, ratio, 0, 0);

        // The three buttons are the thirds of the picture.

        zone = { left: row.left - box.left, width: row.width };

        radius = Math.min(height * 0.235, zone.width / 4.4);

        centreY = frameCentre(0);

        measureHeadline(box);

    }


    // A line showing through a word space looks like a dash, and one beside
    // a full stop looks like an exclamation mark. The drawing is kept out
    // of spaces, punctuation and the gap between the two lines.

    function measureHeadline(box) {

        clearAreas = [];

        const em = parseFloat(getComputedStyle(headline).fontSize);

        const lines = [...headline.children];

        lines.forEach(line => {

            const text = line.firstChild;
            const area = line.getBoundingClientRect();

            for (let i = 0; i < text.length; i++) {

                if (!" .\u2019".includes(text.data[i])) {
                    continue;
                }

                const range = document.createRange();

                range.setStart(text, i);
                range.setEnd(text, i + 1);

                const character = range.getBoundingClientRect();

                clearAreas.push([
                    character.left - box.left - em * 0.06,
                    area.top - box.top - 1,
                    character.width + em * 0.12,
                    area.height + em * 0.1
                ]);

            }

        });

        const [first, second] = lines.map(line => {

            const range = document.createRange();

            range.selectNodeContents(line);

            return range.getBoundingClientRect();

        });

        const top = lines[1].getBoundingClientRect().top - box.top;

        clearAreas.push([
            second.left - box.left,
            top - em * 0.12,
            first.right - second.left,
            em * 0.28
        ]);

    }


    // A point at distance t (0 to 4) around a square.

    function squarePoint(x, y, half, t) {

        const side = Math.floor(t) % 4;
        const along = (t % 1) * 2 * half - half;

        return [
            [x + along, y - half],
            [x + half, y + along],
            [x - along, y + half],
            [x - half, y - along]
        ][side];

    }


    function traceSegments(index) {

        const frame = FRAMES[index];
        const x = frameX[index];
        const y = frameCentre(index);
        const half = radius * frame.size;

        // A thin joint stays when a gap closes, so the frame still
        // reads as separate pieces that have locked together.

        const joint = Math.max(4, radius * 0.035) / (half * 2);

        context.beginPath();

        frame.gaps.forEach(([start, length], gap) => {

            const next = frame.gaps[(gap + 1) % frame.gaps.length];

            const size = joint + (length - joint) * openness[index];

            const nextSize = joint + (next[1] - joint) * openness[index];

            // Gaps close towards their own middle.

            const from = start + length / 2 + size / 2;

            let to = next[0] + next[1] / 2 - nextSize / 2;

            if (to < from) {
                to += 4;
            }

            context.moveTo(...squarePoint(x, y, half, from));

            for (let corner = Math.floor(from) + 1; corner < to; corner++) {
                context.lineTo(...squarePoint(x, y, half, corner));
            }

            context.lineTo(...squarePoint(x, y, half, to));

        });

    }


    function drawTargetFrame() {

        const thickness = radius * 0.19;

        const found = openness[0] < 0.12;

        context.lineJoin = "miter";
        context.lineCap = "butt";

        traceSegments(0);

        context.lineWidth = thickness;
        context.strokeStyle = found ? colors.signal : colors.line;
        context.stroke();

        if (found) {

            context.strokeStyle = grain;
            context.stroke();

        } else {

            // Hollow while it is still searching.

            context.lineWidth = thickness - 4;
            context.strokeStyle = colors.background;
            context.stroke();

        }

    }


    function drawBottle() {

        const tall = radius * 1.42;
        const top = centreY - tall / 2;

        // It turns as it travels.

        const spin = (bottleX - thirdCentre(CENTRE)) / (radius * 0.9);

        context.strokeStyle = colors.line;
        context.lineWidth = 1;

        // Rings

        PROFILE.forEach(([level, size]) => {

            const wide = size * tall;

            context.globalAlpha = 0.75;

            context.beginPath();

            context.ellipse(
                bottleX,
                top + level * tall,
                wide,
                wide * TILT,
                0,
                0,
                Math.PI * 2
            );

            context.stroke();

        });

        // Lines from top to bottom, fainter at the back

        for (let i = 0; i < MERIDIANS; i++) {

            const angle = spin + i * Math.PI * 2 / MERIDIANS;

            context.globalAlpha = Math.sin(angle) > 0 ? 0.95 : 0.35;

            context.beginPath();

            PROFILE.forEach(([level, size], point) => {

                const x = bottleX + Math.cos(angle) * size * tall;

                const y = top + level * tall +
                    Math.sin(angle) * size * tall * TILT;

                if (point) {
                    context.lineTo(x, y);
                } else {
                    context.moveTo(x, y);
                }

            });

            context.stroke();

        }

        context.globalAlpha = 1;

    }


    function draw() {

        context.clearRect(0, 0, width, height);

        for (let i = FRAMES.length - 1; i > 0; i--) {

            traceSegments(i);

            context.lineWidth = FRAMES[i].line;
            context.strokeStyle = colors.line;
            context.stroke();

        }

        drawTargetFrame();

        drawBottle();

        clearAreas.forEach(area => context.clearRect(...area));

    }


    // ======================================
    // MOVEMENT
    // ======================================

    // Put everything in its final, locked place.

    function settle() {

        bottleX = thirdCentre(position);

        frameX = FRAMES.map((frame, index) => frameTarget(index));

        openness = FRAMES.map(() => 0);

        draw();

    }


    function step(time) {

        frameRequest = 0;

        const seconds = Math.min((time - lastTime) / 1000, 0.05);

        lastTime = time;

        const ease = speed => 1 - Math.exp(-speed * seconds);

        const goal = thirdCentre(position);

        bottleX += (goal - bottleX) * ease(9);

        let moving = Math.abs(goal - bottleX) > 0.5;

        FRAMES.forEach((frame, index) => {

            const target = frameTarget(index);

            frameX[index] += (target - frameX[index]) * ease(frame.speed);

            // A frame closes once it has arrived, so the lock spreads
            // from the bottle outwards.

            const arrived =
                Math.abs(target - frameX[index]) < radius * 0.04;

            const wanted = arrived ? 0 : 1;

            openness[index] +=
                (wanted - openness[index]) * ease(arrived ? 9 : 14);

            if (
                Math.abs(target - frameX[index]) > 0.5 ||
                openness[index] > 0.01
            ) {
                moving = true;
            }

        });

        if (moving) {

            draw();

            requestStep();

        } else {

            settle();

        }

    }


    function requestStep() {

        if (!frameRequest && onScreen) {
            frameRequest = requestAnimationFrame(step);
        }

    }


    function animate() {

        if (reducedMotion.matches) {

            settle();

        } else if (!frameRequest) {

            lastTime = performance.now();

            requestStep();

        }

    }


    // ======================================
    // THE REAL ALGORITHM
    // ======================================

    function summary() {

        const boxHeight = radius * 1.42;
        const boxWidth = boxHeight * 0.48;

        // The bottle only moves sideways, but it is drawn above the middle
        // of the canvas. The frame is measured around the bottle, so its
        // height does not change the answer.

        const frameHeight = centreY * 2;

        const detection = {
            class: "bottle",
            score: 0.9,
            bbox: [
                thirdCentre(position) - zone.left - boxWidth / 2,
                centreY - boxHeight / 2,
                boxWidth,
                boxHeight
            ]
        };

        return window.VisionSpatial.generateSpatialSummary(
            window.VisionSpatial.processDetections(
                [detection],
                zone.width,
                frameHeight
            )
        );

    }


    function moveTo(next) {

        position = next;

        buttons.forEach((button, index) => {

            button.setAttribute(
                "aria-pressed",
                String(index === position)
            );

        });

        const text = summary();

        if (sentence.textContent !== text) {
            sentence.textContent = text;
        }

        animate();

    }


    // ======================================
    // INPUT
    // ======================================

    let introTimers = [];

    function endIntro() {

        introTimers.forEach(clearTimeout);

        introTimers = [];

    }


    buttons.forEach((button, index) => {

        button.addEventListener("click", () => {

            endIntro();

            moveTo(index);

            live.textContent = sentence.textContent;

        });

    });


    // Moving the mouse over the drawing moves the bottle. Touch and
    // keyboard use the buttons.

    hero.addEventListener("pointermove", event => {

        const box = canvas.getBoundingClientRect();

        if (
            event.pointerType !== "mouse" ||
            event.clientY > box.bottom
        ) {
            return;
        }

        const x = (event.clientX - box.left - zone.left) / zone.width;

        // The text beside the drawing is not part of the picture.

        if (x < 0 || x > 1) {
            return;
        }

        endIntro();

        const next = Math.min(RIGHT, Math.floor(x * 3));

        if (next !== position) {
            moveTo(next);
        }

    });


    if (window.speechSynthesis) {

        hearBtn.addEventListener("click", () => {

            const utterance =
                new SpeechSynthesisUtterance(sentence.textContent);

            // The same voice settings as the demo.

            utterance.lang = "en-IN";

            utterance.rate = 0.95;

            window.speechSynthesis.cancel();

            window.speechSynthesis.speak(utterance);

        });

        window.addEventListener("pagehide", () => {
            window.speechSynthesis.cancel();
        });

    } else {

        hearBtn.hidden = true;

    }


    // ======================================
    // TAPES
    // ======================================

    const tapes = document.getElementById("tapes");
    const tapeToggle = document.getElementById("tapeToggle");

    tapeToggle.addEventListener("click", () => {

        const paused = tapes.classList.toggle("paused");

        tapeToggle.querySelector("use").setAttribute(
            "href",
            paused ? "#icon-play" : "#icon-pause"
        );

        tapeToggle.querySelector("span").textContent =
            paused ? "Play moving text" : "Pause moving text";

    });


    // ======================================
    // START
    // ======================================

    function refresh() {

        readColors();

        measure();

        settle();

    }


    refresh();

    // The headline is watched too, because it changes when its font loads.

    const resize = new ResizeObserver(() => {
        measure();
        settle();
    });

    [canvas, controls, headline].forEach(item => resize.observe(item));

    document.fonts?.ready.then(() => {
        measure();
        settle();
    });

    new MutationObserver(refresh).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme", "data-text-size"]
    });


    // Stop drawing when the hero is off screen.

    new IntersectionObserver(entries => {

        onScreen = entries.at(-1).isIntersecting;

        if (!onScreen) {

            cancelAnimationFrame(frameRequest);

            frameRequest = 0;

        } else {

            animate();

        }

    }).observe(canvas);

    reducedMotion.addEventListener("change", () => {
        endIntro();
        settle();
    });


    // One short pass on load: left, right, then rest in the centre.

    moveTo(CENTRE);

    if (!reducedMotion.matches) {

        introTimers = [
            setTimeout(() => moveTo(LEFT), 400),
            setTimeout(() => moveTo(RIGHT), 1300),
            setTimeout(() => moveTo(CENTRE), 2200)
        ];

    }

})();
