
/* ==========================================
   VISIONVOICE — HANDS-FREE VOICE ENGINE
========================================== */

let isSpeaking = false;

(() => {

    const voiceBtn =
        document.getElementById("voiceBtn");

    const voiceBtnLabel =
        document.getElementById("voiceBtnLabel");

    const voiceStatus =
        document.getElementById("voiceStatus");

    const voiceMessage =
        document.getElementById("voiceMessage");

    const voiceCard =
        document.getElementById("voiceSection");

    const lastHeard =
        document.getElementById("lastHeard");

    const pauseBtn =
        document.getElementById("pauseBtn");

    const stopBtn =
        document.getElementById("stopBtn");

    const soundGate =
        document.getElementById("soundGate");

    const soundGateBtn =
        document.getElementById("soundGateBtn");

    const offlineNote =
        document.getElementById("offlineNote");

    const speechOutput =
        document.getElementById("speechOutput");

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    let recognition = null;

    let enabled = false;
    let recognizing = false;
    let starting = false;
    let processing = false;

    let awake = false;

    // Set by "go to sleep". Voice that has not been woken yet is not
    // asleep in this sense.
    let asleep = false;

    // What other modules were last told, see announceState().
    let announcedState = "";

    let commandTimer = null;
    let restartTimer = null;

    let speechVersion = 0;
    let speechTimer = null;

    // The message being spoken, in short pieces, and the current piece.
    let speechParts = [];
    let speechIndex = 0;
    let speechPaused = false;

    // Reason voice is off, shown until it is turned on again.
    let failure = "";

    let turnedOffByUser = false;
    let awaitingFirstStart = false;

    // Set when voice started before the browser allowed any sound.
    let welcomePending = false;

    const COMMAND_TIMEOUT = 12000;

    const WELCOME =
        "VisionVoice is ready. Say read, money, ask, compare, colour, " +
        "describe, or find and a name. Say help to hear more. Press Space " +
        "to talk or to stop me.";

    // These run as soon as they are heard, without waiting for the browser
    // to decide that the sentence has ended.
    const QUICK = [
        "stop", "speech_stop", "read", "match", "colour", "describe", "help"
    ];

    const QUICK_WAIT = 700;

    let quickTimer = null;

    // True just after the user asked to talk, so that speech which is not
    // a command gets an answer. Otherwise it is ignored: it may be meant
    // for someone else in the room.
    let directedUntil = 0;

    // Set while a question such as "What should I find?" is open:
    // { answer, anything, until }.
    let question = null;

    // Commands that still work while such a question is open.
    const CONTROLS = ["stop", "speech_stop", "sleep", "cancel_search", "help"];

    const FAILURES = {

        permission:
            "Voice is off because the microphone is blocked. Allow the " +
            "microphone in your browser's site settings, then press " +
            "Turn on voice.",

        microphone:
            "Voice is off because no microphone was found. Connect a " +
            "microphone, then press Turn on voice.",

        network:
            "Voice is off because the speech service could not be " +
            "reached. Check your internet connection, then press " +
            "Turn on voice.",

        unsupported:
            "Voice commands do not work in this browser. Use the " +
            "buttons, or open this page in Chrome or Edge."

    };

    // "Usually", because some browsers recognise speech on the device.

    const OFFLINE =
        "You're offline. Finding objects still works with the buttons. " +
        "Scene descriptions need internet, and voice commands usually " +
        "do too.";

    const FAILURE_TYPES = {
        "not-allowed": "permission",
        "service-not-allowed": "permission",
        "audio-capture": "microphone",
        "network": "network"
    };


    // The browser stays silent until the user has pressed something.

    function soundAllowed() {

        return usesScreenReader() ||
            navigator.userActivation?.hasBeenActive !== false;

    }


    function usesScreenReader() {

        return !window.speechSynthesis ||
            document.documentElement.dataset.speechOutput ===
                "screen-reader";

    }


    // ======================================
    // WAKE PHRASE
    // ======================================

    const wakePattern =
        /^(?:(?:hey|hi|hello|ok|okay)\s+(?:vision\s*voice|vision\s*boys|vision\s*wise)\b|جاگو|ہیلو وژن وائس)/i;


    // ======================================
    // UPDATE USER INTERFACE
    // ======================================

    function updateUI() {

        let state = "off";

        let label = "Microphone off";

        let message = failure ||
            "Press Turn on voice to use voice commands.";

        if (enabled) {

            state = "standby";

            label = "Standby";

            message = 'Say "Hey VisionVoice" to begin.';

            if (awake) {

                state = "listening";

                label = "Listening";

                message = "Say read, compare, colour, describe or find.";

            }

            if (processing) {

                state = "processing";

                label = "Processing";

                message = "Working on it.";

            }

            if (isSpeaking) {

                state = "speaking";

                label = "Speaking";

                message = "Press Escape or Stop to interrupt.";

            }

            if (speechPaused) {

                label = "Paused";

                message = "Press Play to continue.";

            }

        }

        if (voiceCard) {

            voiceCard.dataset.voiceState = state;

            voiceCard.toggleAttribute("data-paused", speechPaused);

        }

        setText(voiceStatus, label);

        setText(voiceMessage, message, !enabled && !!failure);

        setText(
            voiceBtnLabel,
            enabled ? "Turn off voice" : "Turn on voice"
        );

        stopBtn.disabled = !isSpeaking;

        // VisionVoice cannot pause a screen reader. Pause stays enabled
        // while paused so that it does not lose keyboard focus.

        pauseBtn.disabled = !isSpeaking || usesScreenReader();

        voiceBtn.classList.toggle(

            "listening",

            enabled && awake && !isSpeaking && !processing

        );

        announceState();

    }


    // The beacon gets quieter during speech and stops during sleep.

    function announceState() {

        const detail = {
            speaking: isSpeaking && !speechPaused,
            asleep
        };

        const key = JSON.stringify(detail);

        if (key === announcedState) {
            return;
        }

        announcedState = key;

        document.dispatchEvent(
            new CustomEvent("visionvoice:voice-state", { detail })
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

            recognition.lang =
                window.VisionLanguage?.isUrdu() ? "ur-PK" : "en-IN";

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

            150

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

    // Chrome cuts off some voices after about 15 seconds, so long text is
    // spoken as separate pieces of about 10 seconds or less.

    const MAX_PART_LENGTH = 140;

    function splitMessage(message) {

        const sentences =
            message.match(
                /[^.!?۔؟\n]+(?:[.!?۔؟]+(?!\s|$)[^.!?۔؟\n]+)*[.!?۔؟]*/g
            ) ||
            [message];

        const parts = [];

        for (const sentence of sentences) {

            let rest = sentence.trim();

            while (rest.length > MAX_PART_LENGTH) {

                // Break at the last comma, or the last space, that fits.

                const start = rest.slice(0, MAX_PART_LENGTH);

                const comma = Math.max(
                    start.lastIndexOf(", "),
                    start.lastIndexOf("; "),
                    start.lastIndexOf(": ")
                );

                const space = start.lastIndexOf(" ");

                const end = comma > 40 ? comma + 1
                    : space > 0 ? space
                    : MAX_PART_LENGTH;

                parts.push(rest.slice(0, end).trim());

                rest = rest.slice(end).trim();

            }

            if (rest) {
                parts.push(rest);
            }

        }

        return parts;

    }


    function finishSpeech() {

        isSpeaking = false;

        speechPaused = false;

        updateUI();

        scheduleRestart();

        scheduleCommandTimeout();

        // If the page opened offline, this follows the first message.

        announceOffline();

    }


    function speakCurrentPart() {

        const version = speechVersion;

        window.VisionSpeech.say(speechParts[speechIndex], {

            onend() {

                // Ignore events from cancelled speech

                if (version !== speechVersion) {
                    return;
                }

                speechIndex++;

                if (speechIndex < speechParts.length) {
                    speakCurrentPart();
                } else {
                    finishSpeech();
                }

            },

            onerror(event) {

                if (event.error === "not-allowed") {
                    showSoundGate();
                }

                if (version === speechVersion) {
                    finishSpeech();
                }

            }

        });

    }


    function speak(message) {

        if (!message) {

            return;

        }

        clearCommandTimeout();

        clearTimeout(speechTimer);

        speechVersion++;

        isSpeaking = true;

        speechPaused = false;

        suspendRecognition();

        window.VisionSpeech.cancel();

        updateUI();

        // In Urdu mode the words are translated first. A newer message, or
        // Stop, changes speechVersion and this one is dropped.

        if (window.VisionLanguage?.needs(message)) {

            const version = speechVersion;

            window.VisionLanguage.translate(message).then(urdu => {

                if (version === speechVersion) {
                    deliver(urdu);
                }

            });

            return;

        }

        deliver(message);

    }


    function deliver(message) {

        if (usesScreenReader()) {

            // Clearing first makes a repeated message announce again.
            // The microphone stays off for about as long as the
            // message takes to read.

            speechOutput.textContent = "";

            speechTimer = setTimeout(() => {

                speechOutput.textContent = message;

                speechTimer = setTimeout(
                    finishSpeech,
                    Math.min(12000, 800 + message.length * 55)
                );

            }, 100);

            return;

        }


        speechParts = splitMessage(message);

        speechIndex = 0;

        speakCurrentPart();

    }


    // Pausing stops the voice and remembers the current piece. The
    // browser's own pause() is not used: it also blocks later speech, and
    // some browsers cannot resume from it.

    function pauseSpeaking() {

        if (!isSpeaking || speechPaused || usesScreenReader()) {
            return;
        }

        speechPaused = true;

        speechVersion++;

        window.VisionSpeech.cancel();

        updateUI();

    }


    // Returns false when nothing was paused.

    function resumeSpeaking() {

        if (!speechPaused) {
            return false;
        }

        speechPaused = false;

        updateUI();

        speakCurrentPart();

        return true;

    }


    pauseBtn.addEventListener("click", pauseSpeaking);


    function stopSpeaking() {

        speechVersion++;

        clearTimeout(speechTimer);

        window.VisionSpeech.cancel();

        speechOutput.textContent = "";

        isSpeaking = false;

        speechPaused = false;

        updateUI();

        scheduleRestart();

        scheduleCommandTimeout();

    }


    // ======================================
    // STANDBY MODE
    // ======================================

    function standby(announce = true) {

        awake = false;

        asleep = true;

        clearCommandTimeout();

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

        asleep = false;

        directedUntil = Date.now() + 10000;

        updateUI();

        window.VisionAssist?.sound("listening");

    }


    // The Talk button and the Space key: stop talking and listen now.
    // With "answer", the next words go to it unless they are a command.

    function listenNow(answer = null, anything = false) {

        if (!recognition) {

            speak(FAILURES.unsupported);

            return false;

        }

        stopSpeaking();

        question = answer &&
            { answer, anything, until: Date.now() + 25000 };

        if (!enabled) {

            enableVoice();

            awaitingFirstStart = false;

        }

        activate();

        scheduleRestart();

        return true;

    }


    // ======================================
    // HANDLE RECOGNIZED COMMAND
    // ======================================

    async function runCommand(command) {

        if (processing) {
            return;
        }

        clearCommandTimeout();

        clearTimeout(quickTimer);

        directedUntil = 0;

        awake = true;

        asleep = false;

        processing = true;

        window.VisionAssist?.sound("heard");

        suspendRecognition();

        setText(lastHeard, `You said: ${command}`);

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

        recognition.interimResults = true;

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

            if (awaitingFirstStart) {

                awaitingFirstStart = false;

                welcome();

            }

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

                clearTimeout(quickTimer);

                if (!result.isFinal) {

                    const heard = result[0].transcript.trim();

                    const intent =
                        window.VisionCommands.parse(heard)?.intent;

                    if (awake && !question && QUICK.includes(intent)) {

                        quickTimer = setTimeout(
                            () => runCommand(heard), QUICK_WAIT
                        );

                    }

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

                        setText(lastHeard, "You said: Hey VisionVoice");

                        activate();

                    }

                    return;

                }


                // Ignore ordinary speech while in standby

                if (!awake) {
                    continue;
                }


                // Prefer alternatives that match known commands

                const command =
                    alternatives.find(text =>

                        window.VisionCommands.parse(text)

                    );

                // The answer to an open question, unless it is a command.
                // With "anything", even words that are a command are the
                // answer, apart from the controls.

                if (question && Date.now() < question.until) {

                    const { answer, anything } = question;

                    question = null;

                    const intent = command &&
                        window.VisionCommands.parse(command).intent;

                    if (!intent || (anything && !CONTROLS.includes(intent))) {

                        setText(lastHeard, `You said: ${alternatives[0]}`);

                        answer(alternatives[0]);

                        return;

                    }

                }

                const directed = Date.now() <= directedUntil;

                const words = command || alternatives[0];

                if (window.VisionAsk?.takes(words, directed)) {

                    runCommand(`ask ${words}`);

                } else if (command || directed) {

                    runCommand(words);

                } else {

                    setText(lastHeard, `Heard: ${words}`);

                    continue;

                }

                return;

            }

        };


        recognition.onend = () => {

            starting = false;

            recognizing = false;

            scheduleRestart();

        };


        recognition.onerror = event => {

            // "aborted" is VisionVoice pausing the microphone itself.

            if (
                event.error !== "aborted" &&
                event.error !== "no-speech"
            ) {

                console.warn(
                    "Recognition error:",
                    event.error
                );

            }

            const type = FAILURE_TYPES[event.error];

            if (type && enabled) {
                failVoice(type);
            }

        };

    } else {

        voiceBtn.disabled = true;

        failure = FAILURES.unsupported;

    }


    // Voice stopped by itself: say why, and what to do next.

    function failVoice(type) {

        enabled = false;

        awake = false;

        asleep = false;

        awaitingFirstStart = false;

        welcomePending = false;

        failure = FAILURES[type];

        clearCommandTimeout();

        clearTimeout(restartTimer);

        updateUI();

        // Offline has its own message, so do not give two explanations.

        if (type === "network" && !navigator.onLine) {

            speak(
                offlineSaid
                    ? "Voice is off until you're online again."
                    : `Voice is off. ${OFFLINE}`
            );

            offlineSaid = true;

        } else {

            speak(failure);

        }

    }


    // ======================================
    // CONNECTION
    // ======================================

    let offlineSaid = false;


    function showConnection() {

        setText(offlineNote, OFFLINE);

        offlineNote.hidden = navigator.onLine;

    }


    // Says it once for each time the connection drops, as soon as the
    // browser allows sound.

    function announceOffline() {

        if (navigator.onLine || offlineSaid || !soundAllowed()) {
            return;
        }

        offlineSaid = true;

        speak(OFFLINE);

    }


    window.addEventListener("offline", () => {

        showConnection();

        announceOffline();

    });


    window.addEventListener("online", () => {

        showConnection();

        if (!offlineSaid) {
            return;
        }

        offlineSaid = false;

        speak(
            failure === FAILURES.network
                ? "You're online again. Press Turn on voice to use voice commands."
                : "You're online again."
        );

    });


    showConnection();


    // ======================================
    // TURN ON VOICE AND SOUND BUTTON
    // ======================================

    function showSoundGate() {

        soundGate.hidden = false;

        if (!recognition) {

            setText(
                document.getElementById("soundGateLabel"),
                "Turn on sound"
            );

            setText(
                document.getElementById("soundGateNote"),
                "The page stays silent until you press this."
            );

        }

    }


    function hideSoundGate() {

        if (soundGate.contains(document.activeElement)) {
            voiceCard.focus();
        }

        soundGate.hidden = true;

    }


    function welcome() {

        if (soundAllowed()) {

            welcomePending = false;

            hideSoundGate();

            speak(WELCOME);

        } else {

            welcomePending = true;

            showSoundGate();

        }

    }


    // Any first press unlocks sound, not only the button.

    function onFirstPress() {

        if (navigator.userActivation?.hasBeenActive === false) {
            return;
        }

        document.removeEventListener("click", onFirstPress);

        document.removeEventListener("keyup", onFirstPress);

        if (welcomePending && enabled) {
            welcome();
        }

        // The button that was pressed may be saying something already.

        if (!isSpeaking) {
            announceOffline();
        }

    }

    document.addEventListener("click", onFirstPress);

    document.addEventListener("keyup", onFirstPress);


    soundGateBtn.addEventListener("click", () => {

        welcomePending = false;

        hideSoundGate();

        if (!recognition) {

            speak("Sound is on. " + FAILURES.unsupported);

        } else if (!enabled) {

            enableVoice();

        } else if (!isSpeaking) {

            speak(WELCOME);

        }

    });


    // Start listening without a press only if the user has already
    // allowed the microphone. Otherwise offer the button.

    async function startIfAllowed() {

        let permission = "prompt";

        try {

            const result = await navigator.permissions.query({
                name: "microphone"
            });

            permission = result.state;

        } catch {

            // Some browsers cannot say. Ask with the button instead.

        }

        if (enabled) {
            return;
        }

        if (recognition && permission === "granted") {

            enableVoice();

        } else if (recognition || !soundAllowed()) {

            showSoundGate();

        }

    }


    // ======================================
    // STOP WITH THE ESCAPE KEY
    // ======================================

    document.addEventListener("keydown", event => {

        if (
            event.key !== "Escape" ||
            event.defaultPrevented ||
            document.querySelector("dialog[open]")
        ) {
            return;
        }

        // An open question, such as "What should I find?", ends too.
        question = null;

        directedUntil = 0;

        if (window.VisionApp.isAnalyzing()) {

            window.VisionApp.cancelAnalysis();

        } else if (window.VisionApp.getActiveTask()) {

            window.VisionApp.getActiveTask().cancel();

        } else if (window.VisionLocate.isAsking()) {

            window.VisionLocate.answer(false);

        } else if (isSpeaking) {

            stopSpeaking();

        }

    });


    // The recogniser takes its language when it starts.

    document.addEventListener("visionvoice:language", () => {

        suspendRecognition();

        scheduleRestart();

    });


    // Changing who does the talking ends the current message.

    document.addEventListener("visionvoice:speech-output", () => {

        if (isSpeaking) {
            stopSpeaking();
        }

    });


    // ======================================
    // ENABLE VOICE ASSISTANT
    // ======================================

    function enableVoice() {

        if (!recognition || enabled) {

            return;

        }

        enabled = true;

        // No wake phrase is needed until the user says "go to sleep".
        awake = true;

        asleep = false;

        failure = "";

        turnedOffByUser = false;

        awaitingFirstStart = true;

        updateUI();

        startRecognition();

    }


    // ======================================
    // DISABLE MICROPHONE COMPLETELY
    // ======================================

    function disableVoice() {

        enabled = false;

        awake = false;

        asleep = false;

        awaitingFirstStart = false;

        welcomePending = false;

        clearCommandTimeout();

        clearTimeout(restartTimer);

        suspendRecognition();

        stopSpeaking();

    }


    voiceBtn.addEventListener("click", () => {

        if (enabled) {

            turnedOffByUser = true;

            disableVoice();

        } else {

            hideSoundGate();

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

        resumeSpeaking,

        standby,

        listenNow,

        ask(prompt, answer, { anything = false } = {}) {

            if (!recognition) {
                return false;
            }

            listenNow(answer, anything);

            speak(prompt);

            return true;

        },

        dropQuestion() {
            question = null;
        },

        enable: enableVoice,

        disable: disableVoice,

        isEnabled() {

            return enabled;

        },

        // True while anything is being said, or is paused.

        isBusy() {

            return isSpeaking || !!window.speechSynthesis?.speaking;

        },

        // True while a spoken command is being carried out.

        isProcessing() {

            return processing;

        }

    };


    window.addEventListener("pagehide", () => {

        disableVoice();

    });


    // Back can show this page again from the browser's memory.

    window.addEventListener("pageshow", event => {

        if (!event.persisted) {
            return;
        }

        updateUI();

        if (!turnedOffByUser) {
            startIfAllowed();
        }

    });


    updateUI();

    window.addEventListener("load", startIfAllowed);

})();