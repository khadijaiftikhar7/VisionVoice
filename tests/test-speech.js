const assert = require("node:assert/strict");

const load = require("./load");

const voice = (name, lang, localService, isDefault = false) =>
    ({ name, voiceURI: name, lang, localService, default: isDefault });

const DAVID = voice("David", "en-US", true, true);
const ZIRA = voice("Zira", "en-US", true);
const HEERA = voice("Heera", "en-IN", true);
const NEERJA = voice("Neerja Online", "en-IN", false);
const HEDDA = voice("Hedda", "de-DE", true);


// Order: installed only, Indian English first, then the default.

const { rankVoices } = load("speech.js").VisionSpeech;

const names = voices => [...rankVoices(voices)].map(item => item.name);

assert.deepEqual(names([NEERJA, ZIRA, DAVID]), ["David", "Zira"]);
assert.deepEqual(names([ZIRA, DAVID, HEERA, NEERJA]), ["Heera", "David", "Zira"]);
assert.deepEqual(names([HEDDA, NEERJA]), []);
assert.deepEqual(names([]), []);
assert.deepEqual(names([voice("Android", "en_IN", true)]), ["Android"]);


// A pretend browser. "broken" voices never start, or give an error.

function browser(voices, broken = {}) {

    const spoken = [];

    const speechSynthesis = {
        getVoices: () => voices,
        cancel() {},
        speak(utterance) {

            const name = utterance.voice?.name ?? "browser's choice";

            spoken.push(name);

            if (broken[name] === "error") {
                utterance.onerror({ error: "synthesis-failed" });
            } else if (!broken[name]) {
                utterance.onstart({});
                utterance.onend({});
            }

        }
    };

    class SpeechSynthesisUtterance {
        constructor(text) {
            this.text = text;
        }
    }

    // Timers run when the test says so, so nothing has to wait.

    const timers = new Set();

    const window = load({
        speechSynthesis,
        SpeechSynthesisUtterance,
        setTimeout: callback => {
            const timer = { callback };
            timers.add(timer);
            return timer;
        },
        clearTimeout: timer => timers.delete(timer)
    }, "speech.js");

    const runTimers = () => [...timers].forEach(timer => {
        timers.delete(timer);
        timer.callback();
    });

    const say = () => {

        const result = { ended: 0, failed: 0 };

        window.VisionSpeech.say("Hello", {
            onend: () => result.ended++,
            onerror: () => result.failed++
        });

        return result;

    };

    return { spoken, say, runTimers, speech: window.VisionSpeech };

}


// The installed voice is used even when an online one matches better.

let page = browser([NEERJA, DAVID, ZIRA]);

assert.equal(page.say().ended, 1);
assert.deepEqual(page.spoken, ["David"]);


// Only online voices: the browser chooses, as before.

page = browser([NEERJA]);

assert.equal(page.say().ended, 1);
assert.deepEqual(page.spoken, ["browser's choice"]);


// A voice that never starts is replaced, and not tried again.

page = browser([DAVID, ZIRA], { David: "silent" });

let result = page.say();

assert.equal(result.ended, 0);
page.runTimers();
assert.equal(result.ended, 1);
assert.equal(result.failed, 0);

page.say();
assert.deepEqual(page.spoken, ["David", "Zira", "Zira"]);


// So is a voice that gives an error.

page = browser([DAVID, ZIRA], { David: "error" });

assert.equal(page.say().ended, 1);
assert.deepEqual(page.spoken, ["David", "Zira"]);


// Nothing works: say so, so the app does not wait for ever.

page = browser([DAVID], { "David": "silent", "browser's choice": "silent" });

result = page.say();
page.runTimers();
page.runTimers();
assert.deepEqual(result, { ended: 0, failed: 1 });

// It still tries next time.

page.say();
assert.equal(page.spoken.length, 3);


// A message sent before the list of voices arrives is kept, not lost.

const late = [];

page = browser(late);
result = page.say();
assert.deepEqual(page.spoken, []);

late.push(NEERJA, DAVID);
page.runTimers();
assert.deepEqual(page.spoken, ["David"]);
assert.equal(result.ended, 1);

// Only the newest one is spoken.

page = browser([]);
page.say();
result = page.say();
page.runTimers();
assert.deepEqual(page.spoken, ["browser's choice"]);
assert.equal(result.ended, 1);


// Stopping a message also stops the retry.

page = browser([DAVID, ZIRA], { David: "silent" });

result = page.say();
page.speech.cancel();
page.runTimers();
assert.deepEqual(page.spoken, ["David"]);
assert.deepEqual(result, { ended: 0, failed: 0 });
