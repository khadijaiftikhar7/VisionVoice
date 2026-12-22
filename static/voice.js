
/* ==========================================
   VISIONVOICE — HANDS-FREE VOICE ENGINE
========================================== */

let isSpeaking = false;

(() => {

    const voiceBtn =
        document.getElementById("voiceBtn");

    const voiceStatus =
        document.getElementById("voiceStatus");

    const voiceMessage =
        document.getElementById("voiceMessage");

    const voiceCard =
        document.getElementById("voiceSection");

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    let recognition = null;

    let enabled = false;
    let recognizing = false;
    let starting = false;
    let processing = false;

    let awake = false;

    let commandTimer = null;
    let restartTimer = null;

    let speechVersion = 0;

    const COMMAND_TIMEOUT = 12000;


    // ======================================
    // WAKE PHRASE
    // ======================================

    const wakePattern =
        /^(?:hey|hi|hello|ok|okay)\s+(?:vision\s*voice|vision\s*boys|vision\s*wise)\b/i;


    // ======================================
    // UPDATE USER INTERFACE
    // ======================================

    function updateUI() {

        let state = "off";

        let label = "Microphone off";

        if (enabled) {

            state = "standby";

            label = "Standby";

            if (awake) {

                state = "listening";

                label = "Listening";

            }

            if (processing) {

                state = "processing";

                label = "Processing";

            }

            if (isSpeaking) {

                state = "speaking";

                label = "Speaking";

            }

        }

        if (voiceCard) {

            voiceCard.dataset.voiceState = state;

        }

        voiceStatus.textContent = label;

        voiceBtn.textContent = enabled

            ? "Turn Off Voice Assistant"

            : "Enable Voice Assistant";

        voiceBtn.setAttribute(

            "aria-pressed",

            String(enabled)

        );

        voiceBtn.classList.toggle(

            "listening",

            enabled && awake && !isSpeaking && !processing

        );

    }


    // ======================================
    // COMMAND TIMEOUT
    // ======================================

    function clearCommandTimeout() {

        clearTimeout(commandTimer);

        commandTimer = null;

    }


    function scheduleCommandTimeout() {
    clearCommandTimeout();
}


    // ======================================
    // SAFELY START RECOGNITION
    // ======================================

    function startRecognition() {

        if (
            !recognition ||
            !enabled ||
            recognizing ||
            starting ||
            isSpeaking ||
            processing
        ) {

            return;

        }

        try {

            starting = true;

            recognition.start();

        } catch (error) {

            starting = false;

            console.warn(
                "Recognition start:", error.message
            );

            scheduleRestart();

        }

    }


    function scheduleRestart() {

        clearTimeout(restartTimer);

        if (!enabled || isSpeaking || processing) {
            return;
        }

        restartTimer = setTimeout(

            startRecognition,

            400

        );

    }


    function suspendRecognition() {

        clearTimeout(restartTimer);

        if (
            recognition &&
            (recognizing || starting)
        ) {

            try {

                recognition.abort();

            } catch (error) {

                console.warn(error.message);

            }

        }

    }


    // ======================================
    // TEXT TO SPEECH
    // ======================================

    function speak(message) {

        if (!window.speechSynthesis || !message) {

            return;

        }

        clearCommandTimeout();

        const version = ++speechVersion;

        isSpeaking = true;

        suspendRecognition();

        window.speechSynthesis.cancel();

        window.speechSynthesis.resume();

        updateUI();

        const utterance =
            new SpeechSynthesisUtterance(message);

        utterance.lang = "en-IN";

        utterance.rate = 0.95;

        utterance.pitch = 1;


        function finishSpeech() {

            // Ignore events from cancelled speech

            if (version !== speechVersion) {
                return;
            }

            isSpeaking = false;

            updateUI();

            scheduleRestart();

            scheduleCommandTimeout();

        }


        utterance.onend = finishSpeech;

        utterance.onerror = finishSpeech;

        window.speechSynthesis.speak(utterance);

    }


    function stopSpeaking() {

        speechVersion++;

        window.speechSynthesis?.cancel();

        isSpeaking = false;

        updateUI();

        scheduleRestart();

        scheduleCommandTimeout();

    }


    // ======================================
    // STANDBY MODE
    // ======================================

    function standby(announce = true) {

        awake = false;

        clearCommandTimeout();

        voiceMessage.textContent =
            'Say "Hey VisionVoice" to activate commands.';

        updateUI();

        if (announce) {

            speak("Returning to standby.");

        } else {

            scheduleRestart();

        }

    }


    // ======================================
    // ACTIVATE COMMAND LISTENING
    // ======================================

    function activate() {

        awake = true;

        voiceMessage.textContent =
            "Listening for your command.";

        updateUI();

        speak("I'm listening.");

    }


    // ======================================
    // HANDLE RECOGNIZED COMMAND
    // ======================================

    async function runCommand(command) {

        if (processing) {
            return;
        }

        clearCommandTimeout();

awake = true;

processing = true;

        suspendRecognition();

        voiceMessage.textContent =
            `You said: ${command}`;

        updateUI();

        try {

            const parsed =
                window.VisionCommands.parse(command);

            console.log(
                "Recognized intent:",
                parsed
            );

            await window.VisionCommands.execute(
                parsed
            );

        } catch (error) {

            console.error(
                "Command execution failed:",
                error
            );

            speak(
                "I could not complete that action. Please try again."
            );

       } finally {

    processing = false;

    updateUI();

    scheduleRestart();

}
    }


    // ======================================
    // RECOGNITION INITIALIZATION
    // ======================================

    if (SpeechRecognition) {

        recognition = new SpeechRecognition();

        recognition.continuous = true;

        recognition.interimResults = false;

        recognition.lang = "en-IN";

        recognition.maxAlternatives = 3;


        recognition.onstart = () => {

            starting = false;

            recognizing = true;

            if (!enabled || isSpeaking || processing) {

                recognition.abort();

                return;

            }

            updateUI();

            scheduleCommandTimeout();

        };


        recognition.onresult = event => {

            if (!enabled || isSpeaking || processing) {
                return;
            }

            for (
                let i = event.resultIndex;
                i < event.results.length;
                i++
            ) {

                const result = event.results[i];

                if (!result.isFinal) {
                    continue;
                }

                const alternatives =
                    Array.from(result).map(

                        item => item.transcript.trim()

                    );


                // Wake phrase detection

                const wakeTranscript =
                    alternatives.find(text =>

                        wakePattern.test(
                            window.VisionCommands.normalize(text)
                        )

                    );


                if (wakeTranscript) {

                    const normalized =
                        window.VisionCommands.normalize(
                            wakeTranscript
                        );

                    const remainingCommand = normalized

                        .replace(wakePattern, "")

                        .trim();

                    // Combined wake phrase and command

                    if (remainingCommand) {

                        runCommand(remainingCommand);

                    } else {

                        activate();

                    }

                    return;

                }


                // Ignore ordinary speech while in standby

                if (!awake) {
                    continue;
                }


                // Prefer alternatives that match known commands

                const bestCommand =
                    alternatives.find(text =>

                        window.VisionCommands.parse(text)

                    ) || alternatives[0];

                runCommand(bestCommand);

                return;

            }

        };


        recognition.onend = () => {

            starting = false;

            recognizing = false;

            scheduleRestart();

        };


        recognition.onerror = event => {

            console.warn(
                "Recognition error:",
                event.error
            );

            if (

                event.error === "not-allowed" ||

                event.error === "service-not-allowed" ||

                event.error === "audio-capture" ||

                event.error === "network"

            ) {

                enabled = false;

                awake = false;

                clearCommandTimeout();

                clearTimeout(restartTimer);

                voiceMessage.textContent =
                    "Voice recognition is unavailable. " +
                    "Check microphone permission and internet connection.";

                updateUI();

            }

        };

    } else {

        voiceBtn.disabled = true;

        voiceMessage.textContent =
            "Voice recognition is not supported by this browser.";

    }


    // ======================================
    // ENABLE VOICE ASSISTANT
    // ======================================

    function enableVoice() {

        if (!recognition) {

            voiceMessage.textContent =
                "Speech recognition is unavailable.";

            return;

        }

        enabled = true;

        awake = false;

        voiceMessage.textContent =
            'Say "Hey VisionVoice" to begin.';

        updateUI();

        startRecognition();

    }


    // ======================================
    // DISABLE MICROPHONE COMPLETELY
    // ======================================

    function disableVoice() {

        enabled = false;

        awake = false;

        clearCommandTimeout();

        clearTimeout(restartTimer);

        suspendRecognition();

        stopSpeaking();

        voiceMessage.textContent =
            "Voice assistant is turned off.";

        updateUI();

    }


    voiceBtn.addEventListener("click", () => {

        if (enabled) {

            disableVoice();

        } else {

            enableVoice();

        }

    });


    // ======================================
    // PUBLIC VOICE INTERFACE
    // ======================================

    window.speak = speak;

    window.VisionVoice = {

        speak,

        stopSpeaking,

        standby,

        enable: enableVoice,

        disable: disableVoice,

        isEnabled() {

            return enabled;

        }

    };


    window.addEventListener("pagehide", () => {

        disableVoice();

    });


    updateUI();

// Attempt to activate wake-phrase standby
// when the application opens.

window.addEventListener("load", () => {

    if (recognition) {
        enableVoice();
    }

});

})();