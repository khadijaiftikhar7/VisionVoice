
/* ==========================================
   VISIONVOICE — SPEAKING VOICE

   Chooses the voice and makes sure it really
   speaks. Used by both pages.
========================================== */

(() => {

    const synth = window.speechSynthesis;

    // Indian English, when the computer has it.
    const LANGUAGE = "en-IN";

    // A voice that has not started by now is not going to. Installed
    // voices took up to 3 seconds on a very busy computer.
    const START_LIMIT = 5000;

    // Some browsers fill their list of voices late, or never.
    const LIST_LIMIT = 1000;


    let listReady = false;

    // Messages that arrived before the list did.
    let waiting = [];

    // Changes with every message, so an old one cannot come back.
    let turn = 0;

    let startTimer = null;

    // Chrome can drop the end event if nothing holds the utterance.
    let current = null;

    const silentVoices = new Set();


    // Installed English voices, best first. Online voices are left out:
    // they need internet, and Edge has been seen to pick one that stays
    // silent.

    function rankVoices(voices) {

        const score = voice =>
            /^en[-_]IN$/i.test(voice.lang) ? 0
            : voice.default ? 1
            : 2;

        return voices
            .filter(voice =>
                voice.localService && /^en([-_]|$)/i.test(voice.lang)
            )
            .sort((a, b) => score(a) - score(b));

    }


    // The voices to try, in order. null lets the browser choose.

    function voicesToTry() {

        const voices = [...rankVoices(synth.getVoices()), null];

        const working = voices.filter(
            voice => !silentVoices.has(voice?.voiceURI)
        );

        return working.slice(0, 2);

    }


    function whenListReady(callback) {

        if (listReady || synth.getVoices().length) {
            callback();
        } else {
            waiting.push(callback);
        }

    }


    function releaseWaiting() {

        listReady = true;

        const callbacks = waiting;

        waiting = [];

        callbacks.forEach(callback => callback());

    }


    // Speaks one piece of text. Calls onend when it has been said, or
    // onerror when it could not be.

    function say(text, { onend, onerror } = {}) {

        const thisTurn = ++turn;

        clearTimeout(startTimer);

        whenListReady(() => {

            if (thisTurn === turn) {
                tryVoices(voicesToTry());
            }

        });


        function tryVoices([voice, ...others]) {

            const utterance = current = new SpeechSynthesisUtterance(text);

            utterance.lang = voice?.lang || LANGUAGE;

            utterance.rate = 1.05;

            utterance.pitch = 1;

            if (voice) {
                utterance.voice = voice;
            }

            // Ignore events from a message that was stopped, or from a
            // voice that was given up on.

            const isCurrent = () =>
                thisTurn === turn && current === utterance;


            const failed = event => {

                clearTimeout(startTimer);

                if (voice) {
                    silentVoices.add(voice.voiceURI);
                }

                if (!others.length) {

                    current = null;

                    onerror?.(event);

                    return;

                }

                // Forget this one first, so its own events are ignored.

                current = null;

                synth.cancel();

                tryVoices(others);

            };


            utterance.onstart = () => {

                if (isCurrent()) {
                    clearTimeout(startTimer);
                }

            };

            utterance.onend = event => {

                if (isCurrent()) {

                    clearTimeout(startTimer);

                    onend?.(event);

                }

            };

            utterance.onerror = event => {

                if (!isCurrent()) {
                    return;
                }

                // Blocked until the user presses something. Another voice
                // would be blocked too.

                if (event.error === "not-allowed") {

                    clearTimeout(startTimer);

                    onerror?.(event);

                } else {

                    failed(event);

                }

            };

            synth.speak(utterance);

            startTimer = setTimeout(() => {

                if (isCurrent()) {
                    failed({ error: "no-start" });
                }

            }, START_LIMIT);

        }

    }


    function cancel() {

        turn++;

        clearTimeout(startTimer);

        current = null;

        synth?.cancel();

    }


    // Ask for the list now, so it is there by the first message.

    if (synth) {

        synth.addEventListener?.("voiceschanged", releaseWaiting);

        synth.getVoices();

        setTimeout(releaseWaiting, LIST_LIMIT);

    }


    window.VisionSpeech = {

        say,

        cancel,

        rankVoices

    };

})();
