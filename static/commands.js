
/* ==========================================
   VISIONVOICE — COMMAND INTERPRETER
========================================== */

(() => {

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    // Normalize natural language input

    function normalize(text) {

        return text
            .toLowerCase()
            .replace(/[’']/g, "")
            .replace(/[^a-z0-9\s]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

    }


    // ======================================
    // COMMAND DEFINITIONS
    // ======================================

    const rules = [

        {
            intent: "sleep",
            pattern: /^(go to sleep|stop listening|standby|stand by|stop voice control)$/
        },

        {
            intent: "speech_stop",
            pattern: /^(stop speaking|stop talking|be quiet|silence|stop audio)$/
        },

        {
            intent: "cancel_analysis",
            pattern: /^(cancel description|cancel analysis|stop analysis)$/
        },

        {
            intent: "cancel_search",
            pattern: /^(cancel search|cancel the search|stop searching|stop finding|stop object search)$/
        },

        {
            intent: "camera_off",
            pattern: /^(stop|close|disable|turn off|switch off) (the )?camera$/
        },

        {
            intent: "camera_on",
            pattern: /^(start|open|enable|activate|turn on|switch on) (the )?camera$/
        },

        {
            intent: "ar_off",
            pattern: /^(stop|disable|deactivate|turn off|switch off) (the )?(ar|a r|augmented reality|object detection|detection)$/
        },

        {
            intent: "ar_on",
            pattern: /^(start|enable|activate|turn on|switch on) (the )?(ar|a r|augmented reality|object detection|detection)$/
        },

        {
            intent: "describe",
            pattern: /^(describe( my| the)? surroundings|describe( the| this)? scene|describe what you see|what is in front of me|whats in front of me|tell me what you see|describe my environment)$/
        },

        {
            intent: "objects",
            pattern: /^(what objects can you see|what objects are there|what do you detect|what objects are in front of me|list objects|what can you see)$/
        },

        {
            intent: "direction",
            pattern: /^(?:what is|whats|what can you see) (?:on|to|in|at) (?:my |the )?(left|right|centre|center|middle|top|bottom)$/
        },

        {
            intent: "findable",
            pattern: /^what (?:can|(?:objects|things) can) (?:you|i) (?:find|look for|search for)$/
        },

        {
            intent: "find",
            pattern: /^(?:find|locate|look for|where is|wheres|where are|can you find|can you see|search for) (?:my |the |a |an |some |any )?(.+)$/
        },

        // Speech recognition sometimes hears "bacon".

        {
            intent: "beacon_on",
            pattern: /^(?:(?:turn |switch )?(?:the )?(?:beacon|bacon) on|(?:turn on|switch on|start|enable) (?:the )?(?:beacon|bacon))$/
        },

        {
            intent: "beacon_off",
            pattern: /^(?:(?:turn |switch )?(?:the )?(?:beacon|bacon) off|(?:turn off|switch off|stop|disable) (?:the )?(?:beacon|bacon))$/
        },

        {
            intent: "beacon_louder",
            pattern: /^(?:make )?(?:the )?(?:(?:beacon|bacon) louder|louder (?:beacon|bacon))$/
        },

        {
            intent: "beacon_quieter",
            pattern: /^(?:make )?(?:the )?(?:(?:beacon|bacon) (?:quieter|softer)|quieter (?:beacon|bacon))$/
        },

        {
            intent: "brief",
            pattern: /^(brief|brief mode|keep it brief|less detail|less details|short description)$/
        },

        {
            intent: "normal",
            pattern: /^(normal|normal mode|normal description|standard description)$/
        },

        {
            intent: "detailed",
            pattern: /^(detailed|detailed mode|detailed description|more detail|more details|tell me more|explain more)$/
        },

        {
            intent: "repeat",
            pattern: /^(repeat|repeat description|repeat the description|say that again|play description)$/
        },

        {
            intent: "theme_dark",
            pattern: /^(dark mode|enable dark mode|turn on dark mode|switch to dark mode)$/
        },

        {
            intent: "theme_light",
            pattern: /^(light mode|enable light mode|switch to light mode)$/
        },

        {
            intent: "theme_contrast",
            pattern: /^(high contrast|enable high contrast|high contrast mode|switch to high contrast)$/
        },

        {
            intent: "text_large",
            pattern: /^(increase text size|larger text|make text bigger|large text)$/
        },

        {
            intent: "text_small",
            pattern: /^(decrease text size|smaller text|make text smaller)$/
        },

        {
            intent: "text_reset",
            pattern: /^(standard text|reset text size)$/
        },

        {
            intent: "help",
            pattern: /^(help|what can i say|list commands|available commands|what can you do)$/
        }

    ];


    // ======================================
    // IDENTIFY INTENT
    // ======================================

    function parseCommand(text) {

        let command = normalize(text);

        // Understand scene description requests with contextual preferences.

const isDescriptionRequest =
    /\b(describe|description|analyse|analyze)\b/.test(command) ||
    /\b(what is around me|whats around me|what do you see|what is in front of me|whats in front of me)\b/.test(command);

if (isDescriptionRequest) {

    let mode = null;

    if (/\b(brief|briefly|short|shortly|concise|quick summary|less detail|less details)\b/.test(command)) {

        mode = "brief";

    } else if (/\b(detailed|detail|details|thorough|thoroughly|in depth|comprehensive)\b/.test(command)) {

        mode = "detailed";

    } else if (/\b(normal|standard|moderate)\b/.test(command)) {

        mode = "normal";

    }

    // Only handle requests that specify a description preference.
    // Other commands continue through the existing parser.

    if (
        mode &&
        !/^(cancel|stop)\b/.test(command) &&
        !/^(repeat|play)\b/.test(command) &&
        !/^(brief|normal|detailed) (mode|description)$/.test(command)
    ) {

        return {
            intent: "describe_with_mode",
            argument: mode,
            original: text
        };

    }

}

        command = command
            .replace(/^please\s+/, "")
            .replace(/\s+please$/, "")
            .replace(/^could you\s+/, "")
            .replace(/^can you\s+(?=start|stop|open|close|enable|disable|describe|find|locate)/, "");

        for (const rule of rules) {

            const match = command.match(rule.pattern);

            if (match) {

                return {

                    intent: rule.intent,

                    argument: match[1] || null,

                    original: text

                };

            }

        }

        return null;

    }


    // ======================================
    // LIVE DETECTIONS
    // ======================================

    async function getLiveObjects() {

        const success = await window.VisionAR.ensure();

        if (!success) {
            return null;
        }

        // Allow the detector to produce fresh results

        await sleep(1200);

        return window.VisionAR.getObjects();

    }


    // ======================================
    // ACCESSIBILITY PREFERENCES
    // ======================================

    function changeSetting(name, value) {

        const input = document.querySelector(

            `input[name="${name}"][value="${value}"]`

        );

        if (!input) {
            return false;
        }

        input.checked = true;

        input.dispatchEvent(
            new Event("change", {
                bubbles: true
            })
        );

        return true;

    }


    const TEXT_SIZES = ["standard", "large", "extra-large"];


    function stepTextSize(step) {

        const current = Math.max(
            0,
            TEXT_SIZES.indexOf(document.documentElement.dataset.textSize)
        );

        const next = TEXT_SIZES[current + step];

        if (!next) {

            speak(
                step > 0
                    ? "Text is already at the largest size."
                    : "Text is already at the smallest size."
            );

            return;

        }

        changeSetting("textSize", next);

        speak(
            `Text size ${step > 0 ? "increased" : "decreased"} ` +
            `to ${next.replace("-", " ")}.`
        );

    }


    // ======================================
    // BEACON
    // ======================================

    function switchBeacon(on) {

        const isOn = document.documentElement.dataset.guidance !== "voice";

        if (on === isOn) {

            speak(`The beacon is already ${on ? "on" : "off"}.`);

            return;

        }

        changeSetting("guidance", on ? "both" : "voice");

        speak(
            on
                ? "Beacon on."
                : "Beacon off. I will speak positions instead."
        );

    }


    function stepBeaconVolume(step) {

        const input = document.getElementById("beaconVolume");

        const before = input.value;

        // The slider keeps the value inside its own limits.

        input.value = Number(before) + step;

        if (input.value === before) {

            speak(
                step > 0
                    ? "The beacon is already at its loudest."
                    : "The beacon is already at its quietest."
            );

            return;

        }

        ["input", "change"].forEach(
            type => input.dispatchEvent(new Event(type))
        );

        speak(`Beacon volume ${input.value} percent.`);

    }


    // ======================================
    // EXECUTE COMMAND
    // ======================================

    async function execute(parsed) {

        if (!parsed) {

            speak(
                "I did not understand that command. Say help for available commands."
            );

            return;

        }

        const app = window.VisionApp;

        switch (parsed.intent) {


            case "camera_on": {

                const success = await app.startCamera();

                if (success) {
                    speak("Camera is active.");
                }

                break;

            }


            case "camera_off":

                app.stopCamera();

                speak("Camera stopped.");

                break;


            case "ar_on": {

                const success = await window.VisionAR.ensure();

                if (success) {
                    speak("Object detection enabled.");
                }

                break;

            }


            case "ar_off":

                window.VisionAR?.stop();

                speak("Object detection disabled.");

                break;


            case "find": {

                if (!window.VisionFinder) {

                    speak("Object finder is unavailable.");

                    break;

                }

                await window.VisionFinder.start(
                    parsed.argument
                );

                break;

            }


            case "findable":

                speak(window.VisionObjects.describeCategories());

                break;


            case "cancel_search":

                window.VisionFinder?.stop();

                break;


            case "describe_with_mode":

    app.setVerbosity(parsed.argument, false);

    await app.describeScene();

    break;


case "describe":

    await app.describeScene();

    break;


            case "cancel_analysis":

                app.cancelAnalysis();

                break;


            case "objects": {

                const objects = await getLiveObjects();

                if (objects === null) {
                    break;
                }

                speak(

                    window.VisionSpatial
                        .generateSpatialSummary(objects)

                );

                break;

            }


            case "direction": {

                const objects = await getLiveObjects();

                if (objects === null) {
                    break;
                }

                // "Middle" on its own means between left and right.

                const area = {
                    center: "centre",
                    middle: "centre"
                }[parsed.argument] || parsed.argument;

                const zone = {
                    left: "Left",
                    centre: "Centre",
                    right: "Right",
                    top: "Upper",
                    bottom: "Lower"
                }[area];

                const matches = objects.filter(

                    object =>
                        object.direction === zone ||
                        object.vertical === zone

                );

                if (!matches.length) {

                    speak(
                        `No recognizable objects detected in the ${area} region.`
                    );

                } else {

                    speak(

                        window.VisionSpatial
                            .generateSpatialSummary(matches)

                    );

                }

                break;

            }


            case "beacon_on":

                switchBeacon(true);

                break;


            case "beacon_off":

                switchBeacon(false);

                break;


            case "beacon_louder":

                stepBeaconVolume(20);

                break;


            case "beacon_quieter":

                stepBeaconVolume(-20);

                break;


            case "brief":

            case "normal":

            case "detailed":

                app.setVerbosity(parsed.intent);

                break;


            case "repeat":

                app.repeatDescription();

                break;


            case "speech_stop":

                window.VisionVoice.stopSpeaking();

                break;


            case "sleep":

                window.VisionVoice.standby();

                break;


            case "theme_dark":

                changeSetting("theme", "dark");

                speak("Dark mode enabled.");

                break;


            case "theme_light":

                changeSetting("theme", "light");

                speak("Light mode enabled.");

                break;


            case "theme_contrast":

                changeSetting("theme", "contrast");

                speak("High contrast mode enabled.");

                break;


            case "text_large":

                stepTextSize(1);

                break;


            case "text_small":

                stepTextSize(-1);

                break;


            case "text_reset":

                changeSetting("textSize", "standard");

                speak("Standard text size restored.");

                break;


            case "help":

                speak(
                    "You can ask me to start or stop the camera, " +
                    "enable or disable object detection, " +
                    "find an object such as a bottle or phone, " +
                    "tell you what I can find, " +
                    "cancel a search, turn the beacon on or off, describe your surroundings, " +
                    "list visible objects, change description detail, " +
                    "repeat a description, change accessibility settings, " +
                    "or go to sleep."
                );

                break;

        }

    }


    window.VisionCommands = {

        parse: parseCommand,

        execute,

        normalize

    };

})();
