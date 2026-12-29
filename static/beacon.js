
/* ==========================================
   VISIONVOICE — AUDIO BEACON

   Beeps that guide the user to an object:
   side to side is stereo position, height is
   pitch, and closeness to the centre is speed.
========================================== */

(() => {

    // ======================================
    // FROM POSITION TO SOUND
    // Pure functions, so they can be tested without audio. Offsets run
    // from -1 to 1. Right and up are positive.
    // ======================================

    const limit = (value, low, high) =>
        Math.max(low, Math.min(high, value));

    const mapping = {

        // Stereo position: -1 is the left ear, 1 is the right.

        pan(offsetX) {
            return limit(offsetX, -1, 1);
        },

        // 440 Hz at the bottom, 880 Hz at the top. One octave, spread so
        // that equal steps sound equal.

        pitch(offsetY) {
            return 440 * 2 ** ((limit(offsetY, -1, 1) + 1) / 2);
        },

        // 0 at the centre and 1 at any edge.

        distance(offsetX, offsetY) {
            return limit(
                Math.max(Math.abs(offsetX), Math.abs(offsetY)), 0, 1
            );
        },

        // Beeps a second: 1.5 at the edge, up to 7 near the centre.

        rate(distance) {
            return 7 - 5.5 * limit(distance, 0, 1);
        },

        // Harder to enter than to leave, so it does not switch back and
        // forth at the limit.

        isCentred(distance, wasCentred) {
            return distance <= (wasCentred ? 0.25 : 0.15);
        },

        // Move towards a new value over about a quarter of a second.

        smooth(current, target, seconds) {
            return target +
                (current - target) * Math.exp(-seconds / 0.12);
        },

        // Loudness is not even across a plain 0 to 1 scale.

        gain(volume) {
            return 0.6 * limit(volume, 0, 1) ** 2;
        }

    };


    const BEEP_LENGTH = 0.06;

    const CENTRED_INTERVAL = 1.2;

    // With no fresh result for this long, the position is out of date.
    const STALE_AFTER = 1000;

    // Sounds are placed on the audio clock this far ahead, so a busy page
    // does not disturb the rhythm.
    const LOOK_AHEAD = 0.15;
    const TICK = 25;

    // How loud the beacon is while the app speaks.
    const DUCKED = 0.2;


    let audio = null;
    let output = null;

    let volume = 0.5;

    // A search wants the beacon, even if it is paused at the moment.
    let started = false;

    let asleep = false;
    let voiceAsleep = false;
    let speaking = false;

    let timer = null;
    let lastTick = 0;

    // Latest offsets, the smoothed ones, and when they arrived.
    let target = null;
    let current = null;
    let updatedAt = 0;

    let centred = false;
    let lastSoundAt = -Infinity;

    let scheduled = [];

    // The example in Settings, while it plays.
    let example = null;


    // ======================================
    // AUDIO OUTPUT
    // ======================================

    // Browsers block sound until the user has pressed something.

    function openAudio() {

        if (navigator.userActivation?.hasBeenActive === false) {
            return;
        }

        if (!audio) {

            if (!window.AudioContext) {
                return;
            }

            audio = new AudioContext();

            output = audio.createGain();

            output.gain.value = 0;

            output.connect(audio.destination);

        }

        if (audio.state === "suspended") {
            audio.resume().catch(() => {});
        }

        setLevel();

    }


    function setLevel() {

        if (output) {

            output.gain.setTargetAtTime(
                mapping.gain(volume) * (speaking ? DUCKED : 1),
                audio.currentTime,
                0.03
            );

        }

    }


    // One note with a soft start and end, so it does not click.

    function playNote({ at, length, from, to = from, pan = 0, type }) {

        const oscillator = audio.createOscillator();
        const envelope = audio.createGain();
        const panner = audio.createStereoPanner();

        const soft = 0.012;

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, at);
        oscillator.frequency.exponentialRampToValueAtTime(to, at + length);

        envelope.gain.setValueAtTime(0, at);
        envelope.gain.linearRampToValueAtTime(1, at + soft);
        envelope.gain.setValueAtTime(1, at + length - soft);
        envelope.gain.linearRampToValueAtTime(0, at + length);

        panner.pan.setValueAtTime(pan, at);

        oscillator.connect(envelope).connect(panner).connect(output);

        oscillator.start(at);
        oscillator.stop(at + length);

        const note = { oscillator, at };

        scheduled.push(note);

        oscillator.onended = () => {
            scheduled = scheduled.filter(item => item !== note);
        };

    }


    // Drop notes that have not started. One that has is over in a moment.

    function cancelScheduled() {

        scheduled
            .filter(note => note.at > audio.currentTime)
            .forEach(note => note.oscillator.stop(0));

        lastSoundAt = -Infinity;

    }


    function playPosition(at) {

        if (centred) {

            // Two rising notes, unlike any beep.

            playNote({ at, length: 0.11, from: 660, type: "sine" });

            playNote({ at: at + 0.12, length: 0.16, from: 990, type: "sine" });

        } else {

            playNote({
                at,
                length: BEEP_LENGTH,
                from: mapping.pitch(current.offsetY),
                pan: mapping.pan(current.offsetX),
                type: "triangle"
            });

        }

    }


    // ======================================
    // RHYTHM
    // ======================================

    function tick() {

        const now = performance.now();

        const seconds = (now - lastTick) / 1000;

        lastTick = now;

        example?.move(now);

        if (!target || !audio || audio.state !== "running") {
            return;
        }

        if (now - updatedAt > STALE_AFTER) {

            loseTarget();

            return;

        }

        current = {
            offsetX: mapping.smooth(current.offsetX, target.offsetX, seconds),
            offsetY: mapping.smooth(current.offsetY, target.offsetY, seconds)
        };

        const distance =
            mapping.distance(current.offsetX, current.offsetY);

        const wasCentred = centred;

        centred = mapping.isCentred(distance, wasCentred);

        // Say so at once, rather than at the next repeat.

        const interval = centred === wasCentred
            ? centred ? CENTRED_INTERVAL : 1 / mapping.rate(distance)
            : 0.3;

        const next = Math.max(
            audio.currentTime + 0.01,
            lastSoundAt + interval
        );

        if (next < audio.currentTime + LOOK_AHEAD) {

            playPosition(next);

            lastSoundAt = next;

        }

    }


    function isPaused() {

        return !example && (!started || asleep || document.hidden);

    }


    // Start or stop the clock to match the current state.

    function refresh() {

        if (isPaused()) {

            clearInterval(timer);

            timer = null;

            silence();

        } else {

            openAudio();

            if (!timer) {

                lastTick = performance.now();

                timer = setInterval(tick, TICK);

            }

        }

    }


    function silence() {

        target = null;
        current = null;
        centred = false;

        if (audio) {
            cancelScheduled();
        }

    }


    function setTarget(offsetX, offsetY) {

        target = { offsetX, offsetY };

        // A new find starts where the object is.

        current ??= target;

        updatedAt = performance.now();

    }


    function loseTarget() {

        if (!target) {
            return;
        }

        silence();

        if (audio?.state === "running") {

            playNote({
                at: audio.currentTime + 0.02,
                length: 0.45,
                from: 600,
                to: 200,
                type: "sine"
            });

        }

    }


    // ======================================
    // EXAMPLE
    // ======================================

    // Each step is said, shown, and then heard. "path" gives the offsets
    // for a progress from 0 to 1.

    const EXAMPLE = [
        {
            text: "Object on the left. Beeps get faster as it nears the centre.",
            path: part => [-1 + part * 0.7, 0]
        },
        {
            text: "Object in the centre.",
            path: () => [0, 0]
        },
        {
            text: "Object on the right.",
            path: part => [0.3 + part * 0.7, 0]
        },
        {
            text: "Higher beeps mean the object is higher up.",
            path: part => [0.5, part * 2 - 1]
        },
        {
            text: "This means the object is lost.",
            lost: true
        }
    ];

    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));


    // Resolves when the example ends or is stopped.

    async function playExample(showText = () => {}) {

        stopExample();

        const run = example = { move() {} };

        silence();

        refresh();

        for (const step of EXAMPLE) {

            if (example !== run) {
                return;
            }

            showText(step.text);

            window.speak(step.text);

            do {
                await wait(100);
            } while (example === run && speaking);

            if (example !== run) {
                return;
            }

            if (step.lost) {

                setTarget(0.5, 0);

                loseTarget();

                await wait(700);

            } else {

                const startedAt = performance.now();

                run.move = now => setTarget(
                    ...step.path(Math.min(1, (now - startedAt) / 2200))
                );

                await wait(2400);

                run.move = () => {};

                if (example === run) {
                    silence();
                }

            }

        }

        if (example === run) {
            stopExample();
        }

    }


    function stopExample() {

        if (!example) {
            return;
        }

        example = null;

        silence();

        refresh();

    }


    // ======================================
    // PAGE AND VOICE STATE
    // ======================================

    document.addEventListener("visionvoice:voice-state", event => {

        // Only a change counts. A search started with the button plays
        // even if voice is still asleep.

        if (event.detail.asleep !== voiceAsleep) {
            asleep = voiceAsleep = event.detail.asleep;
        }

        speaking = event.detail.speaking;

        setLevel();

        refresh();

    });


    document.addEventListener("visibilitychange", () => {

        if (document.hidden) {
            stopExample();
        }

        refresh();

    });


    window.addEventListener("pagehide", () => {

        stopExample();

        stop();

    });


    // A search can start before the browser allows sound.

    ["click", "keyup"].forEach(type => {

        document.addEventListener(type, () => {

            if (!isPaused()) {
                openAudio();
            }

        });

    });


    // ======================================
    // PUBLIC INTERFACE
    // ======================================

    function start() {

        started = true;

        // A new search plays even if voice was asleep.

        asleep = false;

        if (!example) {
            silence();
        }

        refresh();

    }


    function stop() {

        started = false;

        refresh();

    }


    window.VisionBeacon = {

        mapping,

        start,

        stop,

        update({ offsetX, offsetY }) {

            if (!example && !isPaused()) {
                setTarget(offsetX, offsetY);
            }

        },

        lost() {

            if (!example) {
                loseTarget();
            }

        },

        // Silent until the next update, without the sound for "lost".

        pause() {

            if (!example) {
                silence();
            }

        },

        // From 0 to 1.

        setVolume(value) {

            volume = limit(value, 0, 1);

            setLevel();

        },

        // True while a search is using the beacon. False while it is
        // paused by sleep or a hidden page.

        isActive() {
            return started && !asleep && !document.hidden;
        },

        playExample,

        stopExample,

        isExamplePlaying() {
            return !!example;
        }

    };

})();
