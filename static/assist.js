
/* ==========================================
   VISIONVOICE — EASY CONTROLS

   Keys, large buttons, short sounds and
   vibration, so that the app can be used
   without seeing the screen.
========================================== */

(() => {

    const byId = id => document.getElementById(id);


    // ======================================
    // SOUNDS
    // Short tones: faster than a spoken "I'm listening".
    // ======================================

    const SOUNDS = {
        listening: { tones: [660, 990], buzz: 40 },
        heard: { tones: [880], buzz: 20 },
        working: { tones: [440], buzz: 0, volume: 0.05 },

        // While aiming: high when the writing is in view, low when not.
        near: { tones: [1200], buzz: 0, volume: 0.08 },
        away: { tones: [300], buzz: 0, volume: 0.06 }
    };

    let audio = null;

    function sound(name) {

        const { tones, buzz, volume = 0.12 } = SOUNDS[name];

        // Browsers allow sound and vibration only after a first press.

        if (navigator.userActivation?.hasBeenActive === false) {
            return;
        }

        if (buzz) {
            navigator.vibrate?.(buzz);
        }

        const Context = window.AudioContext || window.webkitAudioContext;

        if (!Context) {
            return;
        }

        audio ??= new Context();

        audio.resume();

        tones.forEach((pitch, index) => {

            const start = audio.currentTime + index * 0.09;

            const tone = audio.createOscillator();

            const level = audio.createGain();

            tone.frequency.value = pitch;

            level.gain.setValueAtTime(volume, start);

            level.gain.exponentialRampToValueAtTime(0.001, start + 0.08);

            tone.connect(level).connect(audio.destination);

            tone.start(start);

            tone.stop(start + 0.09);

        });

    }


    // A soft tick while a picture is being looked at, so that waiting is
    // never silent.

    const WAITS =
        /^\/(read|describe|compare|locate|ask|learn|find-mine|which|money|colour)$/;

    const send = window.fetch.bind(window);

    window.fetch = async (address, options) => {

        if (!WAITS.test(address)) {
            return send(address, options);
        }

        const ticking = setInterval(() => sound("working"), 900);

        try {
            return await send(address, options);
        } finally {
            clearInterval(ticking);
        }

    };


    // ======================================
    // BUTTONS
    // ======================================

    function askWhatToFind() {

        const asked = window.VisionVoice.ask(
            "What should I find?",
            name => window.VisionCommands.execute(
                window.VisionCommands.parse(`find ${name}`)
            )
        );

        // Without voice commands, type the name instead.

        if (!asked) {
            byId("targetObject").focus();
        }

    }


    function stopEverything() {

        if (window.VisionApp.isAnalyzing()) {
            window.VisionApp.cancelAnalysis();
        }

        window.VisionApp.stopTasks();

        if (window.VisionFinder.isSearching()) {
            window.VisionFinder.stop(false);
        }

        window.VisionVoice.dropQuestion();

        window.VisionVoice.stopSpeaking();

        navigator.vibrate?.(60);

    }


    byId("talkBtn").addEventListener("click", () => {

        window.VisionVoice.listenNow();

    });

    byId("findAskBtn").addEventListener("click", askWhatToFind);

    byId("stopAllBtn").addEventListener("click", stopEverything);


    // The first press turns on the camera too, so there is nothing else to
    // look for.

    byId("soundGateBtn").addEventListener("click", () => {

        window.VisionApp.startCamera();

    });

    byId("soundGate").addEventListener("click", event => {

        if (event.target.closest("button") === null) {
            byId("soundGateBtn").click();
        }

    });


    // ======================================
    // KEYS
    // ======================================

    const KEYS = {
        r: "readBtn",
        c: "matchBtn",
        k: "colourBtn",
        d: "describeBtn",
        f: "findAskBtn",
        a: "askBtn",
        m: "moneyBtn",
        n: "moneyAddBtn",
        t: "rememberBtn"
    };

    document.addEventListener("keydown", event => {

        if (
            event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
            document.querySelector("dialog[open]") ||
            event.target.closest?.("input, textarea, select")
        ) {
            return;
        }

        // On a button or a link, Space already presses it.

        if (event.key === " ") {

            if (!event.target.closest?.("button, a, summary")) {

                event.preventDefault();

                byId("talkBtn").click();

            }

            return;

        }

        const button = byId(KEYS[event.key.toLowerCase()]);

        if (!button) {
            return;
        }

        event.preventDefault();

        // Describe needs the camera, and can start it by itself.

        if (button.id === "describeBtn") {
            window.VisionApp.describeScene();
        } else {
            button.click();
        }

    });


    window.VisionAssist = {

        sound,

        askWhatToFind,

        stopEverything

    };


    // A keyboard or screen reader user starts on the one thing to press.

    window.addEventListener("load", () => {

        setTimeout(() => {

            if (!byId("soundGate").hidden) {
                byId("soundGateBtn").focus();
            }

        }, 300);

    });

})();
