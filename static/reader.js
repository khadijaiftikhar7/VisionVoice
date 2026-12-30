
/* ==========================================
   VISIONVOICE — READ TEXT ALOUD

   Sends one sharp picture to Gemini, then reads
   what came back and says what is unsure.
========================================== */

(() => {

    // ======================================
    // DATES
    // Pure functions, so they can be tested without a camera.
    // ======================================

    const MONTHS = [
        "January", "February", "March", "April", "May", "June", "July",
        "August", "September", "October", "November", "December"
    ];

    const DATE_PATTERN = /\b(\d{1,4})\s?[\s./-]\s?(\d{1,2})\s?[\s./-]\s?(\d{4}|\d{2})\b/;


    // A label is unlikely to show a date further away than this.

    const YEARS_BACK = 6;
    const YEARS_AHEAD = 12;


    // Every date that numbers such as "03 04 27" could mean.

    function readDate(text, thisYear = new Date().getFullYear()) {

        const match = String(text).match(DATE_PATTERN);

        if (!match) {
            return [];
        }

        const parts = match.slice(1);

        const makeDate = (day, month, year) => {

            const fullYear = Number(year) + (year.length === 2 ? 2000 : 0);

            const date = new Date(fullYear, month - 1, day);

            const exists =
                year.length !== 1 && year.length !== 3 &&
                date.getMonth() === month - 1 &&
                date.getDate() === Number(day);

            return exists &&
                fullYear >= thisYear - YEARS_BACK &&
                fullYear <= thisYear + YEARS_AHEAD
                ? { day: Number(day), month: Number(month), year: fullYear }
                : null;

        };

        const [first, second, third] = parts;

        const options = [
            makeDate(first, second, third),
            makeDate(second, first, third),
            makeDate(third, second, first)
        ].filter(Boolean);

        // The fourth of April is the same either way round.

        return options.filter((date, index) =>
            options.findIndex(other =>
                other.day === date.day &&
                other.month === date.month &&
                other.year === date.year
            ) === index
        );

    }


    // A voice reads "03/04/27" as one particular date. With spaces it reads
    // the numbers that are printed.

    function speakable(text) {

        return text
            .replace(
                /\b(\d{1,4})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(\d{4}|\d{2})\b/g,
                "$1 $2 $3"
            )
            .replace(/\b(\d{1,2})\s?[/]\s?(\d{4}|\d{2})\b/g, "$1 $2")
            .replace(/\[unclear\]/gi, "unclear");

    }


    // Empty when the order is clear.

    function explainDate(text, thisYear) {

        const options = readDate(text, thisYear);

        if (options.length < 2) {
            return "";
        }

        const sameYear =
            options.every(date => date.year === options[0].year);

        const spoken = options.map(({ day, month, year }, index) =>
            `${day} ${MONTHS[month - 1]}` +
            (sameYear && index < options.length - 1 ? "" : ` ${year}`)
        );

        const last = spoken.pop();

        return ` That could be ${spoken.join(", ")} or ${last}.`;

    }


    const DATE_NAMES = {
        expiry: "The expiry date says",
        best_before: "The best before date says",
        manufacture: "The manufacture date says",
        unknown: "There is a date, but not what it is for. It says"
    };


    // The answer to "What is the expiry date?". It never says whether
    // something is safe to use.

    function describeDates(dates, thisYear) {

        const sentence = date =>
            `${DATE_NAMES[date.kind] ?? DATE_NAMES.unknown} ` +
            `${speakable(date.text)}.${explainDate(date.text, thisYear)}`;

        const wanted = dates.filter(
            date => ["expiry", "best_before"].includes(date.kind)
        );

        const others = dates.filter(date => !wanted.includes(date));

        if (wanted.length) {
            return wanted.map(sentence).join(" ");
        }

        return [
            "I can't see an expiry date. It may be on another side.",
            ...others.map(sentence)
        ].join(" ");

    }


    // ======================================
    // WHAT TO SAY
    // ======================================

    // Longer text is offered, not read out at once.
    const SHORT_TEXT = 320;

    const SPELL_LIMIT = 60;

    const PHARMACIST =
        "Please check with a pharmacist before relying on this.";


    function joinWords(words) {

        const list = [...words];

        const last = list.pop();

        return list.length ? `${list.join(", ")} and ${last}` : last;

    }


    // Things that make the text incomplete. Sides come from Gemini as they
    // are in the picture, and are swapped by spatial.js.

    function describeProblems({ cutOff, tooSmall }, facing) {

        const atUser = facing === "user";

        const sides = cutOff.map(
            side => window.VisionSpatial.turnSide(side, atUser)
        );

        const messages = [];

        if (sides.length) {

            messages.push(
                `Some of the text is cut off ${joinWords(sides.map(side => ({
                    left: "on the left",
                    right: "on the right",
                    top: "at the top",
                    bottom: "at the bottom"
                })[side]))}.`
            );

        }

        if (tooSmall) {

            messages.push(
                atUser
                    ? "The text is small. Move it forward, towards the screen."
                    : "The text is small. Move your phone closer."
            );

        }

        return messages;

    }


    function describeDoubts({ unclear, otherLanguage, text, medicine }) {

        const messages = [];

        if (unclear.length) {

            messages.push(
                `I'm not sure about ${joinWords(unclear.map(speakable))}.`
            );

        }

        if (otherLanguage && text) {

            messages.push(
                "There is also some text in another language that I can't read."
            );

        }

        if (medicine) {
            messages.push(PHARMACIST);
        }

        return messages;

    }


    function getParagraphs(text) {

        // A line that goes on in the middle of a sentence is joined to the
        // one before. Any other line gets a pause.

        return text.split(/\n\s*\n/)
            .map(part => part.trim()
                .replace(/\s*\n\s*(?=\p{Ll})/gu, " ")
                .replace(/([.!?:,;])\s*\n\s*/g, "$1 ")
                .replace(/\s*\n\s*/g, ". ")
            )
            .filter(Boolean);

    }


    // Plans everything for one result: what to say now, and the parts left
    // for "next". "only" is "dates" for the expiry question.

    function plan(result, { facing, only, thisYear } = {}) {

        const problems = describeProblems(result, facing);

        const doubts = describeDoubts(result);

        if (!result.text && !result.dates.length) {

            return {
                now: [
                    ...problems,
                    result.otherLanguage
                        ? "The text is in another language that I can't read."
                        : "I can't see any text. Try turning it over, or hold it closer."
                ].join(" "),
                parts: []
            };

        }

        if (only === "dates") {

            return {
                now: [
                    ...problems,
                    describeDates(result.dates, thisYear),
                    ...doubts
                ].join(" "),
                parts: [],
                exact: result.dates.map(date => date.text).join(" ")
            };

        }

        const parts = getParagraphs(result.text);

        // An unclear order is worth saying even when nobody asked.

        const dateNotes = result.dates
            .filter(date => explainDate(date.text, thisYear))
            .map(date =>
                `The date says ${speakable(date.text)}.` +
                explainDate(date.text, thisYear)
            );

        if (result.text.length <= SHORT_TEXT) {

            return {
                now: [
                    ...problems, ...parts.map(speakable).map(endSentence),
                    ...dateNotes, ...doubts
                ].join(" "),
                parts,
                read: parts.length
            };

        }

        return {
            now: [
                ...problems,
                endSentence(introduce(result.summary)),
                ...dateNotes,
                ...doubts,
                "Shall I read all of it?"
            ].join(" "),
            parts,
            read: 0,
            asking: true
        };

    }


    function endSentence(text) {

        return /[.!?]$/.test(text) ? text : `${text}.`;

    }


    // "An electricity bill" becomes "It's an electricity bill".

    function introduce(summary) {

        return /^(an?|the|some|part)\b/i.test(summary)
            ? `It's ${summary[0].toLowerCase()}${summary.slice(1)}`
            : summary || "There is a lot of text";

    }


    function spell(text) {

        const start = text.slice(0, SPELL_LIMIT);

        const letters = [...start].map(letter =>
            letter === " " ? "space"
                : /[\p{L}\p{N}]/u.test(letter) ? letter.toUpperCase()
                : { ".": "dot", ",": "comma", "-": "dash", "/": "slash",
                    ":": "colon", "@": "at", "&": "and", "%": "percent" }[letter]
        ).filter(Boolean);

        return letters.join(", ") +
            (text.length > SPELL_LIMIT ? ". That is only the first part." : ".");

    }


    // ======================================
    // SCREEN
    // ======================================

    const readBtn = document.getElementById("readBtn");

    const readLabel = document.getElementById("readLabel");

    const section = document.getElementById("readSection");

    const summary = document.getElementById("readSummary");

    const output = document.getElementById("readText");

    const nextBtn = document.getElementById("readNextBtn");

    const againBtn = document.getElementById("readAgainBtn");

    const ERRORS = {

        connection:
            "The text could not be read, because there is no connection. " +
            "Check your internet, then try again. Finding objects still works.",

        key:
            "Reading text is not set up. Add a Gemini API key to the .env " +
            "file, then restart VisionVoice. Finding objects still works.",

        failed:
            "The text could not be read. Hold it steady in good light, " +
            "then try again."

    };


    let controller = null;
    let startedAt = 0;

    // The last result: { now, parts, read, asking }. It is only kept here,
    // until the page closes or something else is read.
    let current = null;


    function showResult(title, parts, isError = false) {

        section.hidden = false;

        setText(summary, title, isError);

        output.replaceChildren(...parts.map(part => {

            const paragraph = document.createElement("p");

            paragraph.textContent = part;

            return paragraph;

        }));

        updateButtons();

    }


    function updateButtons() {

        nextBtn.disabled = !current || current.read >= current.parts.length;

        againBtn.disabled = !current;

    }


    // ======================================
    // TAKING THE PICTURE
    // ======================================

    const FRAMES = 3;
    const FRAME_GAP = 100;

    const MEASURE_WIDTH = 320;

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    // Never mirrored, or the writing would be backwards.

    async function captureSharpest(signal) {

        const video = document.getElementById("cameraVideo");

        const { videoWidth: width, videoHeight: height } = video;

        const small = document.createElement("canvas");

        small.width = MEASURE_WIDTH;
        small.height = Math.round(MEASURE_WIDTH * height / width);

        const smallContext =
            small.getContext("2d", { willReadFrequently: true });

        const best = document.createElement("canvas");

        best.width = width;
        best.height = height;

        let bestSharpness = -1;

        for (let frame = 0; frame < FRAMES; frame++) {

            if (frame) {
                await sleep(FRAME_GAP);
            }

            signal.throwIfAborted();

            // Measured and kept from the same moment.

            const picture = await createImageBitmap(video);

            smallContext.drawImage(picture, 0, 0, small.width, small.height);

            const { data } =
                smallContext.getImageData(0, 0, small.width, small.height);

            const grey = Uint8Array.from(
                { length: data.length / 4 }, (_, i) => data[i * 4 + 1]
            );

            const { sharpness } =
                window.VisionCoach.rules.measure(grey, small.width);

            if (sharpness > bestSharpness) {

                bestSharpness = sharpness;

                best.getContext("2d").drawImage(picture, 0, 0);

            }

            picture.close();

        }

        return best.toDataURL("image/jpeg", 0.92);

    }


    // The user needs to hear what to do, and then a moment to do it.

    const INSTRUCTION_LIMIT = 6000;
    const TIME_TO_MOVE = 500;

    async function finishInstruction(signal) {

        const deadline = Date.now() + INSTRUCTION_LIMIT;

        while (window.VisionVoice.isBusy() && Date.now() < deadline) {

            await sleep(100);

            signal.throwIfAborted();

        }

        await sleep(TIME_TO_MOVE);

        signal.throwIfAborted();

    }


    // "only" is "dates" to hear nothing but the dates.

    async function read(only = null) {

        window.VisionApp.stopTasks();

        const request = controller = new AbortController();

        const { signal } = request;

        startedAt = Date.now();

        setText(readLabel, "Cancel");

        const facing = document.documentElement.dataset.cameraFacing;

        speak(
            facing === "user"
                ? "Hold it in front of you."
                : "Point at the text."
        );

        try {

            if (
                !window.VisionApp.isCameraActive() &&
                !await window.VisionApp.startCamera()
            ) {
                return;
            }

            await finishInstruction(signal);

            // Says how to move until all the writing is in view.

            if (await window.VisionAim.guide(signal) !== "off") {
                window.VisionAssist.sound("heard");
                speak("Got it. Reading.");
            }

            await window.VisionCoach.waitForGoodPicture({
                task: "read", signal, timeout: 2000
            });

            signal.throwIfAborted();

            const image = await captureSharpest(signal);

            const response = await fetch("/read", {

                method: "POST",

                headers: { "Content-Type": "application/json" },

                signal,

                // Urdu is copied only if it can then be spoken.

                body: JSON.stringify({
                    image,
                    language: window.VisionLanguage?.canSpeak() ? "ur" : "en"
                })

            }).catch(error => {

                error.isNetworkError = error.name !== "AbortError";

                throw error;

            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Reading failed.");
            }

            current = plan(result, {
                facing: document.documentElement.dataset.cameraFacing,
                only
            });

            // In Urdu mode, what was copied stays as it is written.

            window.VisionLanguage?.keep(current.parts.map(speakable));

            showResult(
                result.summary || "Text",
                current.parts.length ? current.parts
                    : result.dates.length ? result.dates.map(date => date.text)
                    : [current.now]
            );

            speak(current.now);

        } catch (error) {

            if (signal.aborted) {
                return;
            }

            console.error("Reading error:", error);

            const message = ERRORS[
                !navigator.onLine || error.isNetworkError ? "connection"
                    : /api key is missing/i.test(error.message) ? "key"
                    : "failed"
            ];

            current = null;

            showResult(message, [], true);

            speak(message);

        } finally {

            if (controller === request) {
                finish();
            }

        }

    }


    function finish() {

        controller = null;

        setText(readLabel, "Read text");

    }


    // Stops without saying anything.

    function dismiss() {

        controller?.abort();

        finish();

    }


    function cancel() {

        if (controller) {

            dismiss();

            speak("Reading cancelled.");

        }

    }


    // ======================================
    // MOVING THROUGH THE LAST RESULT
    // Nothing here sends another picture.
    // ======================================

    const NOTHING = "I haven't read anything yet. Say read this.";


    function next() {

        if (!current) {

            speak(NOTHING);

            return;

        }

        current.asking = false;

        if (current.read >= current.parts.length) {

            speak("That is the end.");

            return;

        }

        const first = current.read === 0;

        const part = endSentence(speakable(current.parts[current.read]));

        current.read++;

        const left = current.parts.length - current.read;

        speak(
            part + (left === 0 ? " That is the end."
                : first ? " Say next for more."
                : "")
        );

        updateButtons();

    }


    function again() {

        if (!current) {
            speak(NOTHING);
        } else if (current.read && current.read <= current.parts.length &&
            !isShort()) {
            speak(endSentence(speakable(current.parts[current.read - 1])));
        } else {
            speak(current.now);
        }

    }


    function isShort() {

        return current.parts.join(" ").length <= SHORT_TEXT;

    }


    function spellThat() {

        if (!current) {

            speak(NOTHING);

            return;

        }

        speak(spell(
            current.parts[Math.max(0, isShort() ? 0 : current.read - 1)] ||
            current.exact || current.now
        ));

    }


    function answer(agreed) {

        current.asking = false;

        if (agreed) {
            next();
        } else {
            speak("Okay. Say next if you want to hear it later.");
        }

    }


    readBtn.addEventListener("click", () => {

        // The button turns into Cancel, so ignore the second half of a
        // double press.

        if (!controller) {
            read();
        } else if (Date.now() - startedAt > 600) {
            cancel();
        }

    });

    nextBtn.addEventListener("click", next);

    againBtn.addEventListener("click", again);

    window.addEventListener("pagehide", dismiss);


    window.VisionReader = {

        read,

        next,

        again,

        spellThat,

        answer,

        cancel,

        dismiss,

        isBusy() {
            return controller !== null;
        },

        // Waiting for a yes or no about long text.

        isAsking() {
            return !!current?.asking;
        },

        rules: { readDate, describeDates, speakable, plan, spell }

    };

})();
