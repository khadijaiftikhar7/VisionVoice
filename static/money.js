
/* ==========================================
   VISIONVOICE — PAKISTANI MONEY

   Its job: say which rupee notes the user is
   holding, and add them up one at a time.

   A wrong value costs real money, so the server
   answers only when two readings agree. Nothing
   here says whether a note is genuine.
========================================== */

(() => {

    const task = window.VisionShot.createTask("Okay, I stopped.");

    const totalText = document.getElementById("moneyTotal");

    let total = 0;

    // The amounts added, for "remove last".
    let added = [];

    // Read and not yet added. Each reading can be added only once.
    let last = null;

    let warned = false;


    // ======================================
    // WORDS
    // ======================================

    const rupees = amount => `${amount.toLocaleString("en-US")} rupees`;


    function describeNotes(notes) {

        const sum = notes.reduce((a, b) => a + b, 0);

        if (notes.length === 1) {
            return `A ${sum.toLocaleString("en-US")} rupee note.`;
        }

        const values = [...notes];

        const end = values.pop();

        return `${notes.length} notes: ${values.join(", ")} and ${end}. ` +
            `${rupees(sum)} altogether.`;

    }


    function show() {

        if (totalText) {
            totalText.textContent = `Total: ${rupees(total)}`;
        }

    }


    // ======================================
    // ADDING UP
    // ======================================

    function add() {

        if (!last) {

            speak(
                "There is nothing new to add. Show me a note and say money."
            );

            return;

        }

        const amount = last.reduce((a, b) => a + b, 0);

        total += amount;

        added.push(amount);

        last = null;

        show();

        speak(`Added. Total ${rupees(total)}.`);

    }


    function tellTotal() {

        speak(
            added.length
                ? `The total is ${rupees(total)}.`
                : "Nothing has been added yet."
        );

    }


    function removeLast() {

        if (!added.length) {
            speak("Nothing has been added yet.");
            return;
        }

        const amount = added.pop();

        total -= amount;

        show();

        speak(`Removed ${rupees(amount)}. Total ${rupees(total)}.`);

    }


    function clear() {

        total = 0;

        added = [];

        last = null;

        show();

        speak("The total is cleared.");

    }


    // ======================================
    // LOOKING
    // ======================================

    // With "count", what is read is added straight away.

    function check({ count = false } = {}) {

        return task.run(async signal => {

            speak("Hold the note flat.");

            await window.VisionShot.settle(signal, 700);

            last = null;

            const result = await window.VisionShot.post("/money", {
                image: window.VisionShot.capture()
            }, signal);

            if (!result.sure) {

                speak(
                    result.foreign
                        ? "That does not look like a Pakistani rupee note."
                        : result.seen
                            ? "I'm not sure. Show the whole note, flat, " +
                                "in good light."
                            : document.documentElement.dataset
                                .cameraFacing === "user"
                                ? "I can't see a note. Hold it in front " +
                                    "of your face."
                                : "I can't see a note. Point your phone " +
                                    "at it."
                );

                return;

            }

            last = result.notes;

            let words = describeNotes(result.notes);

            if (count) {

                const amount = last.reduce((a, b) => a + b, 0);

                total += amount;

                added.push(amount);

                last = null;

                show();

                words += ` Total ${rupees(total)}.`;

            }

            // Said once: what it can't do, and what to say next.

            if (!warned) {

                warned = true;

                words += count
                    ? " I can't tell if a note is genuine."
                    : " Say add to count it. I can't tell if a note is genuine.";

            }

            speak(words);

        });

    }


    document.getElementById("moneyBtn")
        ?.addEventListener("click", () => check());

    document.getElementById("moneyAddBtn")?.addEventListener("click", add);

    document.getElementById("moneyTotalBtn")
        ?.addEventListener("click", tellTotal);

    document.getElementById("moneyClearBtn")
        ?.addEventListener("click", clear);

    window.addEventListener("pagehide", () => task.dismiss());


    window.VisionMoney = {

        check,

        add,

        tellTotal,

        removeLast,

        clear,

        describeNotes,

        hasTotal: () => added.length > 0,

        isBusy: () => task.isBusy(),

        cancel: () => task.cancel(),

        dismiss: () => task.dismiss()

    };

})();
