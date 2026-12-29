const assert = require("node:assert/strict");

const load = require("./load");

const element = { addEventListener() {} };

const { VisionAsk } = load(
    {
        document: { getElementById: () => element, addEventListener() {} },
        VisionShot: { createTask: () => ({}) }
    },
    "commands.js", "ask.js"
);

const asks = text => VisionAsk.looksLikeQuestion(text);

assert.ok(asks("And when is it due?"));
assert.ok(asks("How much do I have to pay?"));
assert.ok(!asks("What a lovely day"));
assert.ok(!asks("Banana smoothie please"));

// Words are only taken after Talk, or soon after an answer.
assert.ok(!VisionAsk.takes("how much is it", false));
assert.ok(VisionAsk.takes("how much is it", true));
assert.ok(!VisionAsk.takes("start camera", true));
