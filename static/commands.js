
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
            // Letters of any alphabet are kept, for Urdu.
            .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
            .replace(/\s+/g, " ")
            .trim();

    }


    // ======================================
    // COMMAND DEFINITIONS
    // ======================================

    const rules = [

        {
            intent: "urdu",
            pattern: /^(?:urdu|(?:speak|talk)(?: in)? urdu|urdu mode|switch to urdu|اردو|اردو (?:میں )?(?:بولو|بولیں))$/
        },

        {
            intent: "english",
            pattern: /^(?:english|(?:speak|talk)(?: in)? english|english mode|switch to english|انگلش|انگریزی|(?:انگلش|انگریزی) (?:میں )?(?:بولو|بولیں))$/
        },

        // The same commands in Urdu.

        { intent: "stop", pattern: /^(?:رکو|رک جاؤ|بس|خاموش)$/ },

        { intent: "look_again", pattern: /^دوبارہ (?:دیکھو|دیکھیں)$/ },

        { intent: "read_next", pattern: /^(?:اگلا|آگے پڑھو)$/ },

        { intent: "read_again", pattern: /^دوبارہ پڑھو$/ },

        { intent: "sleep", pattern: /^سو جاؤ$/ },

        { intent: "help", pattern: /^مدد(?: کرو| کریں)?$/ },

        { intent: "read", pattern: /^(?:یہ |اسے )?(?:پڑھو|پڑھیں|پڑھ دو)$/ },

        { intent: "match", pattern: /^(?:موازنہ(?: کرو| کریں)?|(?:میرے )?ہاتھ میں کیا ہے)$/ },

        { intent: "colour", pattern: /^(?:رنگ(?: بتاؤ| بتائیں)?|(?:یہ )?کون سا رنگ ہے)$/ },

        { intent: "describe", pattern: /^(?:منظر(?: بتاؤ| بتائیں)?|(?:میرے )?سامنے کیا ہے)$/ },

        { intent: "money", pattern: /^(?:پیسے|نوٹ|(?:یہ )?کتنے (?:کا نوٹ|پیسے) (?:ہے|ہیں))$/ },

        { intent: "money_add", pattern: /^(?:جمع|جمع کرو|شامل کرو)$/ },

        { intent: "money_total", pattern: /^(?:ٹوٹل|کل رقم|کل کتنے (?:ہوئے|ہیں))$/ },

        { intent: "yes", pattern: /^(?:ہاں|جی ہاں|جی)$/ },

        { intent: "no", pattern: /^(?:نہیں|جی نہیں)$/ },

        { intent: "ask", pattern: /^سوال(?: (.+))?$/ },

        { intent: "find_ask", pattern: /^(?:ڈھونڈو|تلاش کرو)$/ },

        { intent: "find", pattern: /^(?:(?:میرا|میری|میرے) )?(.+?) (?:ڈھونڈو|ڈھونڈیں|تلاش کرو|کہاں ہے|کہاں ہیں)$/ },

        { intent: "remember", pattern: /^(?:(?:اسے|یہ) )?یاد رکھو(?: (.+))?$/ },

        // Questions of the user's own, answered by ask.js.

        {
            intent: "ask",
            pattern: /^(?:ask(?: a question| about (?:this|it|the picture))?|question)(?: (.+))?$/
        },

        {
            intent: "new_picture",
            pattern: /^(?:new picture|new photo|take (?:a )?new picture)$/
        },

        // One word is enough for the main actions.

        {
            intent: "read",
            pattern: /^(?:read|read text|read it to me|read to me)$/
        },

        {
            intent: "match",
            pattern: /^(?:compare|match|which is which|what am i holding|what are these|what are they|identify(?: (?:this|these|them))?)$/
        },

        {
            intent: "colour",
            pattern: /^(?:colou?r|what colou?r)$/
        },

        {
            intent: "describe",
            pattern: /^describe$/
        },

        {
            intent: "find_ask",
            pattern: /^(?:find|find something|find an object)$/
        },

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
            intent: "check_picture",
            pattern: /^(?:check (?:my |the )?(?:camera|picture)|is (?:my |the )?picture (?:ok|okay|good|clear))$/
        },

        {
            intent: "check_person",
            pattern: /^am i in (?:the )?(?:frame|picture|view)$/
        },

        // Questions the camera can't answer. This comes early, so nothing
        // else can answer them by mistake.

        {
            intent: "unsafe",
            pattern: /^(?:(?:is it|am i|is this) (?:safe|ok|okay)(?: (?:to |for me to )?(?:walk|go|cross|move|step).*)?|is (?:the |my |this )?(?:path|way|road|street|floor|pavement|route) (?:clear|safe|free).*|can i (?:walk|cross|go|step|move)\b.*|(?:is|are) there (?:any |a )?(?:stairs?|steps?|holes?|traffic|cars?|obstacles?|anything (?:ahead|in my way|in front of me))\b.*|is (?:anything|something) (?:ahead|in my way|in front of me))$/
        },

        {
            intent: "distance",
            pattern: /^how (?:far|close|near)(?: away)? (?:is|are) (?:my |the |a |an )?(.+?)(?: away| from me)?$/
        },

        {
            intent: "closest",
            pattern: /^(?:what|whats|which)(?: (?:object|thing|one))?(?: is)?(?: the)? (?:closest|nearest)(?: (?:object|thing))?(?: to me)?$/
        },

        {
            intent: "closer",
            pattern: /^(?:which|what)(?: one)? is (?:closer|nearer)(?: to me)? (?:my |the |a |an )?(.+) or (?:my |the |a |an )?(.+)$/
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

        // Hand guidance

        {
            intent: "guide_stop",
            pattern: /^(?:stop|cancel|end) (?:guiding(?: my hand)?|hand guidance|the guidance)$/
        },

        {
            intent: "guide",
            pattern: /^(?:(?:guide|lead|move) my hand(?: to (?:my |the |a |an )?(.+))?|(?:start )?hand guidance)$/
        },

        {
            intent: "guide",
            pattern: /^help me (?:to )?(?:grab|reach|reach for|pick up|get|take|touch) (?:my |the |a |an )?(.+)$/
        },

        // Matching and colours

        {
            intent: "match_stop",
            pattern: /^(?:stop|cancel|end) (?:matching|comparing)$/
        },

        {
            intent: "match",
            pattern: /^(?:(?:do|does|are|is) (?:these|this|they|the|my)(?: two)?(?: (?:socks|shoes|gloves|items|things|clothes))? (?:match|matching|a pair|the same(?: colou?r)?)|(?:match|compare) (?:my |these |the |this )?(?:two |a pair of )?(?:socks|shoes|gloves|items|things|clothes|slippers|colou?rs|these|them)|compare (?:these|them|this)|start matching)$/
        },

        {
            intent: "colour",
            pattern: /^(?:(?:what|which) colou?r (?:is|are) (?:this|that|it|these|those|the .+|my .+)|whats (?:the|this) colou?r(?: of (?:this|that|it|my .+|the .+))?|what is the colou?r(?: of .+)?|name (?:this|the) colou?r)$/
        },

        // These come before "find", which also starts with "where".

        {
            intent: "last_seen",
            pattern: /^(?:where|when) (?:did|have) (?:i|you) (?:last |ever )?(?:see|seen) (?:my |the |a |an |some |any )?(.+?)(?: last)?$/
        },

        {
            intent: "near",
            pattern: /^(?:what is|whats|what are|is there anything) (?:near|near to|next to|beside|close to|around) (?:my |the |a |an )?(.+)$/
        },

        {
            intent: "forget",
            pattern: /^forget (?:what you(?: have)? (?:saw|seen)|(?:the |your |all )?sightings|everything)$/
        },

        // Stops the aiming help and takes the picture.

        {
            intent: "take_now",
            pattern: /^(?:(?:take|read) it now|now|take (?:the )?(?:picture|photo)(?: now)?|ابھی(?: لو| پڑھو)?)$/
        },

        // Pakistani money: money.js.

        {
            intent: "money",
            pattern: /^(?:money|(?:what|which) (?:money|note|notes) (?:is|are) (?:this|these|that)|how much (?:money )?(?:is (?:this|that)|am i holding)|(?:check|read|identify) (?:this |the |my )?(?:money|note|notes|cash|currency))$/
        },

        {
            intent: "money_count",
            pattern: /^count (?:(?:my |the |this )?(?:money|notes|cash|it|this))$/
        },

        {
            intent: "money_add",
            pattern: /^add(?: (?:it|that|this))?(?: to (?:the )?total)?$/
        },

        {
            intent: "money_total",
            pattern: /^(?:total|(?:what is|whats|tell me) (?:the|my) total|how much (?:is )?(?:the |in )?total)$/
        },

        {
            intent: "money_remove",
            pattern: /^(?:remove|undo)(?: (?:the )?last(?: one| note)?)?$/
        },

        {
            intent: "money_clear",
            pattern: /^(?:(?:clear|reset) (?:the )?(?:total|count)|start counting again)$/
        },

        // My things: mine.js.

        {
            intent: "remember",
            pattern: /^(?:remember|learn|save)(?: (?:this|that|it|a new thing|my thing))?(?: (?:as|is) (?:(?:my|the|a|an) )?(.+))?$/
        },

        {
            intent: "remember",
            pattern: /^(?:remember|learn|save|this is) my (.+)$/
        },

        {
            intent: "forget_thing",
            pattern: /^forget (?:about )?my (.+)$/
        },

        {
            intent: "which_thing",
            pattern: /^(?:which|what)(?: one)? of my things (?:is (?:this|that|it)|am i holding)$/
        },

        {
            intent: "check_thing",
            pattern: /^is (?:this|that|it) my (.+)$/
        },

        {
            intent: "my_things",
            pattern: /^(?:(?:(?:what are|list|tell me) )?my things|what have you learned|what do you remember)$/
        },

        {
            intent: "findable",
            pattern: /^what (?:can|(?:objects|things) can) (?:you|i) (?:find|look for|search for)$/
        },

        {
            intent: "find",
            pattern: /^(?:find|locate|look for|where is|wheres|where are|can you find|can you see|search for) (?:my |the |a |an |some |any )?(.+)$/
        },

        // Reading. "Repeat" and "say that again" are for descriptions.

        {
            intent: "read",
            pattern: /^(?:read (?:this|it|that|(?:the |this |my )?(?:text|label|letter|box|bottle|packet|bill|page|sign))|what does (?:this|it|that|the label|the letter) say)$/
        },

        {
            intent: "read_dates",
            pattern: /^(?:(?:what is|whats|read|tell me) the (?:expiry|expiration|best before|use by) date|when does (?:this|it) expire|what is the use by|has (?:this|it) expired)$/
        },

        {
            intent: "read_again",
            pattern: /^read (?:it |this |that )?again$/
        },

        {
            intent: "read_next",
            pattern: /^(?:next|next (?:part|paragraph)|keep reading|continue|carry on)$/
        },

        {
            intent: "read_spell",
            pattern: /^spell (?:that|it|this)(?: out)?$/
        },

        {
            intent: "stop",
            pattern: /^stop$/
        },

        // Answers to a question from locate.js or reader.js.

        {
            intent: "yes",
            pattern: /^(?:yes|yeah|yep|sure|ok|okay|go ahead|yes send it)$/
        },

        {
            intent: "no",
            pattern: /^(?:no|nope|no thanks|no thank you|dont|do not send it)$/
        },

        {
            intent: "look_again",
            pattern: /^(?:look|check|try) again$/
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

        command = command
            .replace(/^(?:(?:please|could you|would you|can you|will you|kindly)\s+)+/, "")
            .replace(/\s+please$/, "")
            .replace(/^could you\s+/, "")
            .replace(/^can you\s+(?=start|stop|open|close|enable|disable|describe|find|locate)/, "");

        // Flexible remembered-object commands
const personalResult = (intent, argument = null) => ({
    intent,
    argument,
    second: null,
    original: text
});

// List remembered objects
if (
    /\b(what|which|list|tell|show|name)\b/.test(command) &&
    /\b(remember|remembered|learned|learnt|saved|taught|memorized|memorised)\b/.test(command) &&
    !/\b(where|location|position)\b/.test(command)
) {
    return personalResult("my_things");
}

// Forget all remembered objects
if (
    /^(?:forget|delete|remove|clear|erase) (?:all|everything)\b/.test(command) &&
    !/\b(sightings|history|money|total)\b/.test(command)
) {
    return personalResult("forget_all_things");
}

// Forget a specific remembered object
const forgetMatch = command.match(
    /^(?:forget|delete|remove|unlearn) (?:about )?(?:(?:my|the|remembered|saved) )?(.+)$/
);

if (
    forgetMatch &&
    window.VisionMine?.has(forgetMatch[1])
) {
    return personalResult("forget_thing", forgetMatch[1]);
}

        for (const rule of rules) {

            const match = command.match(rule.pattern);

            if (match) {

                return {

                    intent: rule.intent,

                    argument: match[1] || null,

                    second: match[2] || null,

                    original: text

                };

            }

        }

        // Conservative natural-language fallback. Existing exact rules win.
        const result = (intent, argument = null) => ({intent, argument, second: null, original: text});
        const moneyContext = window.VisionMoney?.hasTotal?.();
        if (/^(?:what(?: is|s)?|tell me|give me|show me|how much|how many|whats)\b/.test(command) &&
            /\b(total|balance|sum|amount counted|counted so far)\b/.test(command) &&
            !/\b(price|cost|calories|distance|time|people|objects|bottles|cups|socks|items)\b/.test(command)) return result("money_total");
        if (/^(?:how much|how many)\b.*\b(money|cash|rupees|pkr)\b.*\b(have i|do i|we|counted|added|so far|altogether|in total)\b/.test(command) ||
            /^how much (?:have (?:i|we) (?:counted|added)|did (?:i|we) count)(?: so far)?$/.test(command)) return result("money_total");
        if (moneyContext && /^(?:how much now|how much so far|how much altogether|what does that add up to|repeat the total)$/.test(command)) return result("money_total");
        if (/^(?:مجھے )?(?:کل رقم|ٹوٹل|کل پیسے)(?: بتاؤ| بتائیں| کتنے ہیں| کتنی ہے)?$/.test(command)) return result("money_total");
        if (/^add (?:this|that|it|the last (?:note|amount))(?: (?:too|as well))?(?: to (?:my|our|the) (?:total|balance))?$/.test(command)) return result("money_add");
        if (/^(?:count|count up|add up) (?:all )?(?:these|those|my|the|this) (?:money|notes|cash|rupees)$/.test(command)) return result("money_count");
        if (/^(?:never mind|cancel|stop looking|end the search|cancel finding)$/.test(command)) return result("stop");
        if (/^(?:help me (?:to )?(?:find|locate|look for)|i (?:want|need) to find|im looking for) (?:my |the |a |an )?(.+)$/.test(command)) return result("find", command.match(/^(?:help me (?:to )?(?:find|locate|look for)|i (?:want|need) to find|im looking for) (?:my |the |a |an )?(.+)$/)[1]);
        if (/^(?:what(?: is|s)? around me|describe (?:my |the |this )?(?:room|area|environment)|what do you see|tell me about my surroundings)$/.test(command)) return result("describe");
        if (/^(?:read (?:this|that|it) (?:out loud|aloud|for me)|tell me what(?: is|s) written (?:here|on this)|what(?: is|s) written (?:here|on this))$/.test(command)) return result("read");
        if (/^(?:are (?:these|they) (?:identical|the same)|do (?:these|they) look (?:alike|the same)|whats the difference between (?:these|them))$/.test(command)) return result("match");
        if (/^(?:tell me (?:its|the) colou?r|identify (?:this|the) colou?r)$/.test(command)) return result("colour");
        if (/^(?:turn|switch) (?:the |my )?camera (?:off|on)$/.test(command)) return result(command.endsWith("off") ? "camera_off" : "camera_on");
        if (/^(?:make (?:the )?text (?:larger|bigger)|enlarge (?:the )?text)$/.test(command)) return result("text_large");
        if (/^(?:make (?:the )?text (?:smaller)|shrink (?:the )?text)$/.test(command)) return result("text_small");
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


    // Answers a question about objects that are in view now. Says why if
    // one of them can't be seen.

    async function askAbout(spokenNames, answer) {

        const targets = spokenNames.map(window.VisionObjects.resolve);

        const unknown = targets.indexOf(null);

        if (unknown >= 0) {

            speak(
                window.VisionObjects.describeUnsupported(spokenNames[unknown])
            );

            return;

        }

        const objects = await getLiveObjects();

        if (objects === null) {
            return;
        }

        const found = targets.map(target => objects.find(
            object => target.labels.includes(object.label)
        ));

        const target = targets.find((_, index) => !found[index]);

        if (!target) {

            speak(answer(found, objects));

        } else if (window.VisionObjects.needsSecond(target.labels)) {

            // Only a search turns on the detector that knows it.

            speak(
                `I have to search for the ${target.name} first. ` +
                `Say find my ${target.name}.`
            );

        } else {

            speak(
                `I can't see ${window.VisionObjects.withArticle(target.name)} now.`
            );

        }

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

                const wasActive = app.isCameraActive();

                const success = await app.startCamera();

                if (success && wasActive) {
                    speak("Camera is active.");
                } else if (success) {
                    await window.VisionCoach.report();
                }

                break;

            }


            case "camera_off":

                app.stopCamera();

                speak("Camera stopped.");

                break;


            case "check_picture":

                await window.VisionCoach.check("picture");

                break;


            case "check_person":

                await window.VisionCoach.check("person");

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

                Promise.resolve(window.VisionFinder.start(
                    window.VisionLanguage && !window.VisionMine?.has(parsed.argument)
                        ? window.VisionLanguage.englishName(parsed.argument)
                        : parsed.argument
                )).catch(error => console.error("Search failed:", error));

                break;

            }


            case "take_now":

                window.VisionAim.takeNow();

                break;


            case "urdu":

                window.VisionLanguage.set("ur");

                break;


            case "english":

                window.VisionLanguage.set("en");

                break;


            case "money":

                window.VisionMoney.check();

                break;


            case "money_count":

                window.VisionMoney.check({ count: true });

                break;


            case "money_add":

                window.VisionMoney.add();

                break;


            case "money_total":

                window.VisionMoney.tellTotal();

                break;


            case "money_remove":

                window.VisionMoney.removeLast();

                break;


            case "money_clear":

                window.VisionMoney.clear();

                break;


            case "remember":

                window.VisionMine.remember(parsed.argument);

                break;


            case "forget_all_things":

    window.VisionMine.forgetAll();

    break;

case "forget_thing":

    window.VisionMine.forget(parsed.argument);

    break;


            case "which_thing":

                window.VisionMine.identify();

                break;


            case "check_thing":

                window.VisionMine.identify(parsed.argument);

                break;


            case "my_things":

                window.VisionMine.tellThings();

                break;


            case "ask":

                // Not awaited, so that "stop" can be heard meanwhile.

                window.VisionAsk.ask(parsed.argument);

                break;


            case "new_picture":

                window.VisionAsk.newPicture();

                break;


            case "find_ask":

                window.VisionAssist.askWhatToFind();

                break;


            case "yes":

            case "no":

                if (window.VisionLocate.isAsking()) {
                    await window.VisionLocate.answer(parsed.intent === "yes");
                } else if (window.VisionReader.isAsking()) {
                    window.VisionReader.answer(parsed.intent === "yes");
                } else {
                    speak("I did not ask anything. Say help for available commands.");
                }

                break;


            case "read":

                // Not awaited, so that "take it now" can be heard.

                window.VisionReader.read();

                break;


            case "read_dates":

                window.VisionReader.read("dates");

                break;


            case "read_again":

                window.VisionReader.again();

                break;


            case "read_next":

                window.VisionReader.next();

                break;


            case "read_spell":

                window.VisionReader.spellThat();

                break;


            case "stop":

                if (window.VisionApp.getActiveTask()) {
                    window.VisionApp.getActiveTask().cancel();
                } else if (window.VisionFinder?.isSearching()) {
                    window.VisionFinder.stop(false);
                    speak("Okay, I stopped.");
                } else {
                    window.VisionVoice.stopSpeaking();
                    speak("Okay.");
                }

                break;


            case "look_again":

                if (!window.VisionMine?.lookAgain()) {
                    await window.VisionLocate.lookAgain();
                }

                break;


            case "findable":

                speak(window.VisionObjects.describeCategories());

                break;


            case "cancel_search": {

    const activeTask = window.VisionApp.getActiveTask();

    if (activeTask) {
        activeTask.cancel();
    } else if (window.VisionFinder?.isSearching()) {
        window.VisionFinder.stop(false);
        speak("Okay, I stopped searching.");
    } else {
        speak("There is no active search.");
    }

    break;
}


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


            case "last_seen":

                speak(window.VisionMemory.describeLastSeen(parsed.argument));

                break;


            case "near":

                await askAbout([parsed.argument], ([object], objects) =>
                    window.VisionRelations.describeNearby(object, objects)
                );

                break;


            case "distance":

                await askAbout([parsed.argument], ([object]) =>
                    window.VisionDistance.describeDistance(object)
                );

                break;


            case "closer":

                await askAbout([parsed.argument, parsed.second], found =>
                    window.VisionDistance.describeCloser(...found)
                );

                break;


            case "closest": {

                const objects = await getLiveObjects();

                if (objects) {
                    speak(window.VisionDistance.describeClosest(objects));
                }

                break;

            }


            case "unsafe":

                speak(
                    "I can't tell you that. Please use your cane, guide dog " +
                    "or another person."
                );

                break;


            case "forget":

                window.VisionMemory.forget();

                break;


            case "guide":

                Promise.resolve(window.VisionHand.start(parsed.argument))
                    .catch(error => console.error("Guidance failed:", error));

                break;


            case "guide_stop":

                if (window.VisionHand.isActive()) {
                    window.VisionHand.stop();
                } else {
                    speak("I am not guiding your hand now.");
                }

                break;


            case "match":

                window.VisionMatch.start();

                break;


            case "match_stop":

                if (window.VisionMatch.isBusy()) {
                    window.VisionMatch.cancel();
                } else {
                    speak("I am not matching anything now.");
                }

                break;


            case "colour":

                await window.VisionMatch.nameColour();

                break;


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
                    "Say read, money, colour, compare, describe, ask, " +
                    "remember this, find my phone, or stop."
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
