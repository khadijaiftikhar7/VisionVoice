
/* ==========================================
   VISIONVOICE — ENGLISH AND URDU

   Its job: let the whole app be used in Urdu.
   Voice commands are heard in Urdu, and what
   the app says is turned into Urdu before it is
   spoken.
========================================== */

(() => {

    const URDU_LETTERS = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

    // A translation slower than this is not worth waiting for.
    const LIMIT = 8000;

    // Said often, so they are ready without waiting or the internet.
    const PHRASES = {
        ["VisionVoice is ready. Say read, money, ask, compare, colour, " +
        "describe, or find and a name. Say help to hear more. Press Space " +
        "to talk or to stop me."]:
            "وژن وائس تیار ہے۔ کہیں: پڑھو، پیسے، سوال، موازنہ، رنگ، منظر، " +
            "یا کسی چیز کا نام لے کر ڈھونڈو۔ مزید سننے کے لیے مدد کہیں۔ " +
            "بولنے یا مجھے روکنے کے لیے اسپیس دبائیں۔",
        ["Say read, to hear text. Compare, to know which item is which. " +
        "Colour. Describe. Or find, and a name, such as find my bottle. " +
        "Ask, then any question about what is in front of you. Money, for " +
        "rupee notes. Remember this, to teach me your own things. Press " +
        "Space to talk, and Escape to stop me."]:
            "لکھا ہوا سننے کے لیے کہیں: پڑھو۔ کون سی چیز کون سی ہے، اس " +
            "کے لیے: موازنہ۔ رنگ جاننے کے لیے: رنگ۔ سامنے کا منظر سننے " +
            "کے لیے: منظر۔ کوئی چیز ڈھونڈنے کے لیے اس کا نام اور ڈھونڈو، " +
            "جیسے: بوتل ڈھونڈو۔ سوال پوچھنے کے لیے: سوال۔ نوٹ کے لیے: " +
            "پیسے۔ اپنی چیز سکھانے کے لیے: یاد رکھو۔ بولنے کے لیے اسپیس " +
            "دبائیں، اور مجھے روکنے کے لیے اسکیپ۔",
        "Hold still.": "ہلیں نہیں۔",
        "Hold the note flat.": "نوٹ کو سیدھا پکڑیں۔",
        "Hold it up. Keep still.": "چیز کو اوپر پکڑیں اور ہلیں نہیں۔",
        "Hold the items up. Keep still.": "چیزیں اوپر پکڑیں اور ہلیں نہیں۔",
        "Okay.": "ٹھیک ہے۔",
        "Okay, I stopped.": "ٹھیک ہے، میں رک گیا۔",
        "What do you want to know?": "آپ کیا جاننا چاہتے ہیں؟",
        "What should I find?": "میں کیا ڈھونڈوں؟",
        "What should I call it?": "اس کا نام کیا رکھوں؟",
        "Looking now.": "دیکھ رہا ہوں۔",
        "That did not work. Please try again.":
            "یہ نہیں ہو سکا۔ دوبارہ کوشش کریں۔",
        "Camera stopped.": "کیمرا بند ہو گیا۔"
    };

    // Names of things in Urdu, for "find".
    const THINGS = {
        "بوتل": "bottle", "فون": "phone", "موبائل": "phone",
        "چابی": "keys", "چابیاں": "keys", "عینک": "glasses",
        "کپ": "cup", "کرسی": "chair", "کتاب": "book", "جوتا": "shoe",
        "جوتے": "shoes", "بٹوہ": "wallet", "گھڑی": "clock",
        "لیپ ٹاپ": "laptop", "بیگ": "bag", "چمچ": "spoon"
    };

    const cache = new Map(Object.entries(PHRASES));

    // Words copied from a label or a letter. They are never translated.
    let kept = [];


    const isUrdu = () => document.documentElement.dataset.language === "ur";


    // A voice of the app's own, or the user's screen reader.

    function canSpeak() {

        return document.documentElement.dataset.speechOutput ===
            "screen-reader" || !!window.VisionSpeech?.hasVoice("ur");

    }


    function needs(message) {

        return isUrdu() && canSpeak() && !URDU_LETTERS.test(message);

    }


    function keep(texts) {

        kept = [...texts].filter(Boolean).sort((a, b) => b.length - a.length);

    }


    // Swaps kept words for marks such as ⟦0⟧, and back again.

    function protect(message) {

        const found = [];

        let text = message;

        for (const words of kept) {

            if (text.includes(words)) {
                text = text.split(words).join(`⟦${found.length}⟧`);
                found.push(words);
            }

        }

        return { text, found };

    }


    function restore(translation, found) {

        let text = translation;

        for (const [number, words] of found.entries()) {

            // A lost mark means lost words, so give up.

            if (!text.includes(`⟦${number}⟧`)) {
                return null;
            }

            text = text.split(`⟦${number}⟧`).join(words);

        }

        return text;

    }


    // Urdu for the message, or the message itself when that can't be had.

    async function translate(message) {

        if (cache.has(message)) {
            return cache.get(message);
        }

        const { text, found } = protect(message);

        // Nothing but copied words: there is nothing to translate.

        if (!text.replace(/⟦\d+⟧|[\s.,!?]/g, "")) {
            return message;
        }

        try {

            const response = await fetch("/translate", {

                method: "POST",

                headers: { "Content-Type": "application/json" },

                signal: AbortSignal.timeout(LIMIT),

                body: JSON.stringify({ texts: [text] })

            });

            const result = await response.json();

            const urdu = response.ok &&
                restore(result.translations[0], found);

            if (!urdu) {
                return message;
            }

            if (cache.size > 200) {
                cache.delete(cache.keys().next().value);
            }

            cache.set(message, urdu);

            return urdu;

        } catch (error) {

            console.warn("Translation failed:", error);

            return message;

        }

    }


    // Called when the user changes the language.

    function announce() {

        if (!isUrdu()) {
            speak("I will speak English now.");
        } else if (canSpeak()) {
            speak("اب میں اردو میں بولوں گا۔");
        } else {
            speak(
                "I will listen for Urdu commands, but this browser has no " +
                "Urdu voice, so I will keep speaking English. Microsoft " +
                "Edge, or an Android phone, can speak Urdu."
            );
        }

    }


    document.getElementById("languageBtn")?.addEventListener("click", () => {

        window.VisionLanguage.set(isUrdu() ? "en" : "ur");

    });


    window.VisionLanguage = {

        isUrdu,

        canSpeak,

        needs,

        keep,

        translate,

        // The English name of a thing said in Urdu.

        englishName: name => THINGS[name?.trim()] ?? name,

        set(language) {

            const input = document.querySelector(
                `input[name="language"][value="${language}"]`
            );

            if (input) {

                input.checked = true;

                input.dispatchEvent(new Event("change", { bubbles: true }));

                announce();

            }

        }

    };

})();
