
/* ==========================================
   VISIONVOICE — ASK GEMINI ABOUT OTHER THINGS

   For things no detector knows. Sends one picture,
   and only after the user has agreed.
========================================== */

(() => {

    const status = document.getElementById("finderStatus");

    const question = document.getElementById("locateQuestion");

    const yesBtn = document.getElementById("locateYesBtn");

    const noBtn = document.getElementById("locateNoBtn");

    const againBtn = document.getElementById("lookAgainBtn");

    const cancelBtn = document.getElementById("cancelFindBtn");

    const findBtn = document.getElementById("findObjectBtn");

    const NAME_LIMIT = 60;

    const STILL_WORKS =
        "I can still find the things I know, like a bottle, keys or a chair.";

    // What was asked about and not yet answered.
    let pendingName = null;

    // For "look again".
    let lastName = null;

    let controller = null;


    // ======================================
    // WORDS
    // ======================================

    const withArticle = name => window.VisionObjects.withArticle(name);

    const isPlural = name => window.VisionObjects.isPlural(name);


    // Less certain than live detection, because it is one picture and a
    // guess from a model that can be wrong.

    function describeResult(name, object) {

        if (!object) {

            return `I don't see ${withArticle(name)} in this picture. ` +
                "Turn a little and say look again.";

        }

        const { direction, vertical, position } = object;

        const place = direction === "Centre" ? `in the ${position}`
            : vertical === "Middle" ? `on the ${position}`
            : position;

        return `I think the ${name} ${isPlural(name) ? "are" : "is"} ${place}.`;

    }


    function describeError(error) {

        if (!navigator.onLine || error.isNetworkError) {
            return `Google Gemini could not be reached. ${STILL_WORKS}`;
        }

        if (/api key is missing/i.test(error.message)) {

            return "Looking for other things is not set up. It needs a " +
                `Gemini API key in the .env file. ${STILL_WORKS}`;

        }

        return `Google Gemini could not check the picture. ${STILL_WORKS}`;

    }


    // ======================================
    // SCREEN
    // ======================================

    function show({ asking = false, busy = false, again = false }) {

        const focused = document.activeElement;

        question.hidden = !asking;
        againBtn.hidden = !again;

        if (busy) {
            cancelBtn.hidden = false;
        } else if (controller === null && !window.VisionFinder.getTarget()) {
            cancelBtn.hidden = true;
        }

        // Do not leave keyboard focus on a hidden button.

        if ([yesBtn, noBtn, againBtn, cancelBtn].includes(focused) &&
            focused.closest("[hidden]")) {
            findBtn.focus();
        }

    }


    function say(message) {

        setText(status, message);

        speak(message);

    }


    // ======================================
    // ASKING FIRST
    // ======================================

    function getSetting() {

        return document.documentElement.dataset.askGemini;

    }


    // Called by the finder for a name it does not know.

    function offer(spokenName) {

        const name = String(spokenName).toLowerCase().trim();

        dismiss();

        if (!name) {

            say("Say or type what you want to find.");

            return;

        }

        if (getSetting() === "never" || name.length > NAME_LIMIT) {

            say(window.VisionObjects.describeUnsupported(name));

            return;

        }

        if (!navigator.onLine) {

            say(
                `I can't look for ${withArticle(name)} without internet. ` +
                STILL_WORKS
            );

            return;

        }

        if (getSetting() === "always") {
            return locate(name);
        }

        pendingName = name;

        show({ asking: true });

        say(
            `I can't look for ${withArticle(name)} myself. ` +
            "Shall I send one picture to Google Gemini?"
        );

    }


    function answer(agreed) {

        const name = pendingName;

        pendingName = null;

        if (!name) {
            return;
        }

        if (agreed) {
            return locate(name);
        }

        show({});

        say("Okay. No picture was sent.");

    }


    // Drops a question or a look-up without saying anything.

    function dismiss() {

        pendingName = null;

        controller?.abort();

        controller = null;

        show({});

    }


    // ======================================
    // LOOKING
    // ======================================

    async function locate(name) {

        window.VisionApp.stopTasks();

        const request = controller = new AbortController();

        const { signal } = request;

        lastName = name;

        show({ busy: true });

        say(`Looking for ${withArticle(name)}.`);

        let again = false;

        try {

            if (
                !window.VisionApp.isCameraActive() &&
                !await window.VisionApp.startCamera()
            ) {

                setText(status, "The camera is needed to find an object.");

                return;

            }

            await window.VisionCoach.waitForGoodPicture({
                task: "locate", signal
            });

            signal.throwIfAborted();

            const video = document.getElementById("cameraVideo");

            const width = video.videoWidth;
            const height = video.videoHeight;

            // The camera may be turned round while Gemini is looking.

            const facing = document.documentElement.dataset.cameraFacing;

            const image = window.VisionApp.captureScene();

            const response = await fetch("/locate", {

                method: "POST",

                headers: { "Content-Type": "application/json" },

                signal,

                body: JSON.stringify({ image, name, facing })

            }).catch(error => {

                error.isNetworkError = error.name !== "AbortError";

                throw error;

            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "The look-up failed.");
            }

            again = true;

            // The box goes through the same step as live detection, which
            // is where left and right are swapped.

            const [object] = result.found
                ? window.VisionSpatial.processDetections(
                    [window.VisionSpatial.fromGeminiBox(
                        result.box, name, width, height
                    )],
                    width,
                    height,
                    { mirrored: facing === "user" }
                )
                : [];

            say(describeResult(name, object));

        } catch (error) {

            if (signal.aborted) {
                return;
            }

            console.error("Look-up error:", error);

            again = true;

            say(describeError(error));

        } finally {

            // A newer look-up looks after the screen itself.

            if (controller === request) {

                controller = null;

                show({ again });

            }

        }

    }


    function lookAgain() {

        if (!lastName) {

            speak("There is nothing to look for again. Say what you want to find.");

            return;

        }

        return locate(lastName);

    }


    function cancel() {

        if (!controller) {
            return;
        }

        controller.abort();

        controller = null;

        show({ again: true });

        say("Look-up cancelled.");

    }


    yesBtn.addEventListener("click", () => answer(true));

    noBtn.addEventListener("click", () => answer(false));

    againBtn.addEventListener("click", lookAgain);


    window.addEventListener("pagehide", dismiss);


    window.VisionLocate = {

        offer,

        answer,

        dismiss,

        cancel,

        lookAgain,

        describeResult,

        isAsking() {
            return pendingName !== null;
        },

        isBusy() {
            return controller !== null;
        }

    };

})();
