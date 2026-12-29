
/* ==========================================
   VISIONVOICE — ASK ANYTHING

   Its job: answer the user's own question about
   what the camera sees, and follow-up questions
   about the same thing.
========================================== */

(() => {

    // For this long after an answer, a question needs no "ask" before it.
    const FOLLOW_UP = 30000;

    // Thumbnails that differ by more than this, on average, are of
    // another view, so a new picture is taken.
    const SAME_VIEW = 18;

    const MOST_TURNS = 4;

    const QUESTION = new RegExp(
        "^(?:what|whats|which|who|whose|where|wheres|how|is|are|am|does|do|" +
        "can|could|why|when|read|tell|and|any|کیا|کون|کتن|کہاں|کیوں|کب)"
    );

    // The picture being talked about: { image, view }.
    let picture = null;

    let turns = [];

    let answeredAt = 0;

    const task = window.VisionShot.createTask("Okay, I stopped.");


    function looksLikeQuestion(text) {

        const words = window.VisionCommands.normalize(text);

        // Urdu puts the question word in the middle of the sentence.

        if (/(?:کیا|کتن|کون|کہاں|کیوں|کب)/.test(words)) {
            return words.includes(" ");
        }

        // "What a lovely day" is a remark to someone else, not a question.

        return QUESTION.test(words) && words.includes(" ") &&
            !/^(?:what an? |how (?:nice|lovely|good|great|cool) )/.test(words);

    }


    function isFollowingUp() {

        return picture !== null && Date.now() - answeredAt < FOLLOW_UP;

    }


    // Should words that were heard be asked as a question? "directed" is
    // true when the user has just pressed Talk.

    function takes(text, directed) {

        if (!directed && !isFollowingUp()) {
            return false;
        }

        const command = window.VisionCommands.parse(text);

        // "Where is the start button?" after reading about a machine is a
        // question, not a search for an object called "start button".

        if (command) {

            if (command.intent === "money_total") {
                return isFollowingUp() && !window.VisionMoney?.hasTotal();
            }

            return command.intent === "find" &&
                isFollowingUp() &&
                !window.VisionObjects.resolve(command.argument) &&
                !window.VisionMine?.has(command.argument);

        }

        return looksLikeQuestion(text);

    }


    function difference(one, two) {

        return one.reduce(
            (sum, value, i) => sum + Math.abs(value - two[i]), 0
        ) / one.length;

    }


    function prompt() {

        const words = "What do you want to know?";

        if (!window.VisionVoice.ask(words, ask, { anything: true })) {
            document.getElementById("askText").focus();
        }

    }


    function ask(question) {

        question = String(question ?? "").trim();

        if (!question) {
            prompt();
            return;
        }

        // The camera can't judge safety, however the question is put.

        if (window.VisionCommands.parse(question)?.intent === "unsafe") {

            speak(
                "I can't tell you that. Please use your cane, guide dog " +
                "or another person."
            );

            return;

        }

        return task.run(async signal => {

            const reuse = isFollowingUp() &&
                difference(picture.view, window.VisionShot.thumbnail()) <
                    SAME_VIEW;

            if (!reuse) {

                speak("Hold still.");

                await window.VisionShot.settle(signal, 700);

                picture = {
                    image: window.VisionShot.capture(),
                    view: window.VisionShot.thumbnail()
                };

                turns = [];

            }

            const { answer } = await window.VisionShot.post("/ask", {
                image: picture.image,
                question,
                history: turns,
                language: document.documentElement.dataset.language,
                facing: document.documentElement.dataset.cameraFacing
            }, signal);

            turns = [...turns, { question, answer }].slice(-MOST_TURNS);

            answeredAt = Date.now();

            document.getElementById("askAnswer").textContent = answer;

            speak(answer);

        });

    }


    function newPicture() {

        picture = null;

        turns = [];

        speak("Okay. Your next question will use a new picture.");

    }


    document.getElementById("askBtn").addEventListener("click", prompt);

    document.getElementById("askForm").addEventListener("submit", event => {

        event.preventDefault();

        const input = document.getElementById("askText");

        if (input.value.trim()) {
            ask(input.value);
            input.value = "";
        }

    });

    window.addEventListener("pagehide", () => task.dismiss());


    window.VisionAsk = {

        ask,

        takes,

        newPicture,

        looksLikeQuestion,

        isBusy: () => task.isBusy(),

        cancel: () => task.cancel(),

        dismiss: () => task.dismiss()

    };

})();
