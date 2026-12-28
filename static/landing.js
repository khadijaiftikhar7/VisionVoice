/* ==========================================
   VISIONVOICE: LANDING PAGE
   The hero runs the app's own spatial.js on a
   made-up detection box. No camera, no microphone.
========================================== */

(() => {

    const hero = document.querySelector(".hero");
    const canvas = document.getElementById("heroCanvas");
    const controls = document.getElementById("heroControls");
    const buttons = [...controls.querySelectorAll("button")];
    const sentence = document.getElementById("heroSentence");
    const live = document.getElementById("heroLive");
    const hearBtn = document.getElementById("hearBtn");
    const pictures = [...document.querySelectorAll("[data-picture]")];

    const context = canvas.getContext("2d");

    const reducedMotion =
        window.matchMedia("(prefers-reduced-motion: reduce)");

    const forcedColors =
        window.matchMedia("(forced-colors: active)");

    const LEFT = 0;
    const CENTRE = 1;
    const RIGHT = 2;


    // ======================================
    // THE DRAWING
    // ======================================

    // Distance between dots. Smaller drawings get finer dots.
    let cell = 4;

    let width = 0;
    let height = 0;
    let zone = { left: 0, width: 1 };

    // The bottle: its height and the space above it. On a wide screen it
    // is taller than the drawing, so its base is cut off below the label.
    let tall = 1;
    let top = 0;

    let position = CENTRE;

    // The marks and the glow follow the bottle a little later.
    let bottleX = 0;
    let markX = 0;

    // 1 is wide open, 0 is closed on the bottle.
    let openness = 0;

    let colors = {};
    let tagFont = "";

    let frameRequest = 0;
    let lastTime = 0;
    let onScreen = true;


    function thirdCentre(index) {

        return zone.left + zone.width * (index + 0.5) / 3;

    }


    function readColors() {

        const style = getComputedStyle(document.documentElement);

        const read = name => style.getPropertyValue(name).trim();

        colors = {
            text: read("--text"),
            background: read("--bg"),
            line: read("--rule"),
            signal: read("--signal"),
            dark: document.documentElement.dataset.theme !== "light"
        };

        // Windows contrast themes change the page but not a canvas.

        if (forcedColors.matches) {

            const page = getComputedStyle(document.body);

            const brightness = page.backgroundColor.match(/[\d.]+/g)
                .slice(0, 3)
                .reduce((sum, value) => sum + Number(value), 0);

            colors = {
                text: page.color,
                background: page.backgroundColor,
                line: page.color,
                signal: "Highlight",
                dark: brightness < 382
            };

        }

        tagFont = `500 ${parseFloat(style.fontSize) * 0.9}px ` +
            read("--font-mono");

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

        cell = height < 420 ? 3 : 4;

        top = height * 0.17;

        tall = Math.min(
            height * 1.2,
            zone.width / 3 * 0.7 / window.VisionDither.BOTTLE_WIDTH
        );

        // On a phone all of it fits, so stand it on the bottom edge.

        if (tall < height - top) {
            top = height - tall - 16;
        }

    }


    // The bottle, in a faint glow of dots.

    function drawDots() {

        const { print, ink, bottleLight } = window.VisionDither;

        const spin = (bottleX - thirdCentre(CENTRE)) / (tall * 0.4);

        const glowY = height * 0.72;
        const glowSize = tall * 0.62;

        print(
            context,
            Math.ceil(width / cell),
            Math.ceil(height / cell),
            cell,
            colors.text,
            (column, row) => {

                const x = (column + 0.5) * cell;
                const y = (row + 0.5) * cell;

                const light = bottleLight(
                    (x - bottleX) / tall,
                    (y - top) / tall,
                    spin
                );

                if (light !== null) {
                    return ink(light, colors.dark);
                }

                const far = Math.hypot((x - markX) * 0.8, y - glowY);

                return Math.max(0, 0.2 * (1 - far / glowSize));

            }
        );

    }


    function corners() {

        const spread = 14 + openness * 26;
        const half = tall * window.VisionDither.BOTTLE_WIDTH / 2 + spread;

        return {
            left: markX - half,
            right: markX + half,
            top: top - spread,
            bottom: Math.min(height - 10, top + tall + spread)
        };

    }


    function drawMarks({ left, right, top, bottom }) {

        const arm = Math.min(34, (right - left) / 4);

        context.beginPath();

        [[left, top, 1, 1], [right, top, -1, 1],
            [left, bottom, 1, -1], [right, bottom, -1, -1]
        ].forEach(([x, y, across, down]) => {

            context.moveTo(x + arm * across, y);
            context.lineTo(x, y);
            context.lineTo(x, y + arm * down);

        });

        context.lineWidth = 5;
        context.lineJoin = "miter";
        context.strokeStyle = openness < 0.12 ? colors.signal : colors.text;
        context.stroke();

    }


    // Lines from the marks to small tags: what was found, and where.

    function drawTags(marks) {

        context.font = tagFont;
        context.textBaseline = "middle";

        const size = parseFloat(tagFont.split(" ")[1]);
        const y = Math.max(size, marks.top - 26);
        const bend = marks.top - y;

        const tag = text => ({
            text,
            width: context.measureText(text).width + size
        });

        const name = tag("bottle");

        // Where the bottle is now, not where it is going.

        const third = Math.floor((bottleX - zone.left) / zone.width * 3);

        const place = tag(
            ["left", "centre", "right"][Math.max(0, Math.min(2, third))]
        );

        const wide = name.width + place.width + 24;
        const need = Math.max(name.width, place.width) + bend + 60;

        const leftFits = marks.left > need;
        const rightFits = width - marks.right > need;

        const sides = leftFits && rightFits
            ? [[-1, [name]], [1, [place]]]
            : width - marks.right > wide + bend + 60 ? [[1, [name, place]]]
            : marks.left > wide + bend + 60 ? [[-1, [place, name]]]
            : [];

        sides.forEach(([direction, tags]) => {

            const start = direction < 0 ? marks.left : marks.right;
            const elbow = start + bend * direction;
            const edge = direction < 0 ? 0 : width;

            context.lineWidth = 1;
            context.strokeStyle = colors.line;
            context.beginPath();
            context.moveTo(elbow, y);
            context.lineTo(edge, y);
            context.stroke();

            context.lineWidth = 2;
            context.strokeStyle =
                openness < 0.12 ? colors.signal : colors.text;
            context.beginPath();
            context.moveTo(start, marks.top);
            context.lineTo(elbow, y);
            context.stroke();

            context.fillStyle = colors.text;
            context.beginPath();
            context.arc(elbow + 22 * direction, y, 5, 0, Math.PI * 2);
            context.fill();

            const room = Math.abs(edge - elbow) - 40;
            const used = tags.reduce((sum, item) => sum + item.width, 0);
            const gap = (room - used) / (tags.length + 1);

            let x = Math.min(elbow, edge) + (direction < 0 ? 0 : 40) + gap;

            tags.forEach(item => {

                context.fillStyle = colors.background;
                context.fillRect(x, y - size * 0.85, item.width, size * 1.7);

                context.lineWidth = 1;
                context.strokeStyle = colors.line;
                context.strokeRect(
                    Math.round(x) + 0.5,
                    Math.round(y - size * 0.85) + 0.5,
                    Math.round(item.width),
                    Math.round(size * 1.7)
                );

                context.fillStyle = colors.text;
                context.fillText(item.text, x + size / 2, y + 1);

                x += item.width + gap;

            });

        });

    }


    function draw() {

        context.clearRect(0, 0, width, height);

        drawDots();

        const marks = corners();

        drawTags(marks);

        drawMarks(marks);

    }


    // ======================================
    // MOVEMENT
    // ======================================

    // Put everything in its final, locked place.

    function settle() {

        bottleX = markX = thirdCentre(position);

        openness = 0;

        draw();

    }


    function step(time) {

        frameRequest = 0;

        const seconds = Math.min((time - lastTime) / 1000, 0.05);

        lastTime = time;

        const ease = speed => 1 - Math.exp(-speed * seconds);

        const goal = thirdCentre(position);

        bottleX += (goal - bottleX) * ease(9);

        markX += (goal - markX) * ease(6.5);

        // The marks close once they have caught up with the bottle.

        const arrived = Math.abs(goal - markX) < tall * 0.03;

        openness += ((arrived ? 0 : 1) - openness) * ease(12);

        if (Math.abs(goal - markX) > 0.5 || openness > 0.01) {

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

        const boxWidth = tall * window.VisionDither.BOTTLE_WIDTH;

        // The bottle only moves sideways, so the frame is measured to put
        // it halfway up. Its height then does not change the answer.

        const frameHeight = tall * 2;

        const detection = {
            class: "bottle",
            score: 0.9,
            bbox: [
                thirdCentre(position) - zone.left - boxWidth / 2,
                tall / 2,
                boxWidth,
                tall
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

            window.VisionSpeech.cancel();

            window.VisionSpeech.say(sentence.textContent);

        });

        window.addEventListener("pagehide", () => {
            window.VisionSpeech.cancel();
        });

    } else {

        hearBtn.hidden = true;

    }


    // ======================================
    // START
    // ======================================

    function refresh() {

        readColors();

        measure();

        settle();

        pictures.forEach(item => {

            window.VisionDither.picture(item, item.dataset.picture, {
                color: colors.text,
                dark: colors.dark
            });

        });

    }


    refresh();

    const resize = new ResizeObserver(() => {
        measure();
        settle();
    });

    [canvas, controls].forEach(item => resize.observe(item));

    document.fonts?.ready.then(() => {
        settle();
    });

    new MutationObserver(refresh).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme", "data-text-size"]
    });


    forcedColors.addEventListener("change", refresh);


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
