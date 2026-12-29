const assert = require("node:assert/strict");

const load = require("./load");

const spoken = [];

const { VisionMoney } = load(
    {
        document: { getElementById: () => null, addEventListener() {} },
        VisionShot: { createTask: () => ({}) },
        speak: text => spoken.push(text)
    },
    "money.js"
);

assert.equal(VisionMoney.describeNotes([500]), "A 500 rupee note.");

assert.equal(
    VisionMoney.describeNotes([1000, 500, 50]),
    "3 notes: 1000, 500 and 50. 1,550 rupees altogether."
);

// Nothing read, so nothing can be added twice or made up.
VisionMoney.add();
assert.match(spoken.at(-1), /nothing new to add/);
assert.equal(VisionMoney.hasTotal(), false);
