const assert = require("node:assert/strict");

const load = require("./load");

const element = { addEventListener() {} };

const { rules } = load(
    { document: { addEventListener() {}, getElementById: () => element } },
    "objects.js", "spatial.js", "reader.js"
).VisionReader;

const YEAR = 2026;


// ======================================
// DATES
// ======================================

const meanings = text => [...rules.readDate(text, YEAR)].map(
    ({ day, month, year }) => `${day}/${month}/${year}`
);

assert.deepEqual(meanings("03 04 27"), ["3/4/2027", "4/3/2027"]);
assert.deepEqual(meanings("EXP 03/04/2027"), ["3/4/2027", "4/3/2027"]);
assert.deepEqual(meanings("23.04.2027"), ["23/4/2027"]);
assert.deepEqual(meanings("04-23-27"), ["23/4/2027"]);
assert.deepEqual(meanings("2027-04-23"), ["23/4/2027"]);
assert.deepEqual(meanings("04 04 27"), ["4/4/2027"]);
assert.deepEqual(meanings("25 03 27"), ["25/3/2027", "27/3/2025"]);
assert.deepEqual(meanings("31 02 99"), []);
assert.deepEqual(meanings("3 APR 2027"), []);
assert.deepEqual(meanings("03/27"), []);

const dates = (...items) => rules.describeDates(
    items.map(([kind, text]) => ({ kind, text })), YEAR
);

assert.equal(
    dates(["expiry", "03 04 27"]),
    "The expiry date says 03 04 27. That could be 3 April or 4 March 2027."
);
assert.equal(
    dates(["expiry", "25/03/27"]),
    "The expiry date says 25 03 27. That could be 25 March 2027 or 27 March 2025."
);
assert.equal(
    dates(["best_before", "APR 2027"]), "The best before date says APR 2027."
);
assert.equal(
    dates(), "I can't see an expiry date. It may be on another side."
);
assert.equal(
    dates(["manufacture", "12 MAR 2025"]),
    "I can't see an expiry date. It may be on another side. " +
    "The manufacture date says 12 MAR 2025."
);
assert.match(dates(["unknown", "2027"]), /can't see an expiry date.*not what it is for/);
assert.doesNotMatch(dates(["manufacture", "2025"], ["expiry", "2027"]), /manufacture/);

// A voice would turn "03/04/27" into one date.

assert.equal(rules.speakable("EXP 03/04/27 LOT 5"), "EXP 03 04 27 LOT 5");
assert.equal(rules.speakable("EXP 03/2027"), "EXP 03 2027");
assert.equal(rules.speakable("and/or 500 mg"), "and/or 500 mg");


// ======================================
// WHAT IS SAID
// ======================================

const RESULT = {
    text: "", summary: "", otherLanguage: false, dates: [], cutOff: [],
    tooSmall: false, unclear: [], medicine: false
};

const plan = (result, options) => rules.plan(
    { ...RESULT, ...result }, { facing: "environment", thisYear: YEAR, ...options }
);

const short = plan({ text: "Green tea\n20 bags\n\nKeep dry and out of\nthe sun." });

assert.equal(short.now, "Green tea. 20 bags. Keep dry and out of the sun.");
assert.equal(short.parts.length, 2);
assert.equal(short.asking, undefined);

const long = plan({
    text: ["Name and address. ".repeat(8), "Amount due. ".repeat(20)].join("\n\n"),
    summary: "An electricity bill"
});

assert.equal(long.now, "It's an electricity bill. Shall I read all of it?");
assert.equal(long.asking, true);
assert.equal(long.parts.length, 2);
assert.equal(long.read, 0);

// Sides swap for a camera that points at the user.

const cut = { text: "Milk", cutOff: ["right"] };

assert.match(plan(cut).now, /^Some of the text is cut off on the right\. Milk\./);
assert.match(
    plan(cut, { facing: "user" }).now,
    /^Some of the text is cut off on the left\. Milk\./
);
assert.match(
    plan({ text: "Milk", cutOff: ["left", "bottom"] }).now,
    /cut off on the left and at the bottom\./
);
assert.match(plan({ text: "Milk", tooSmall: true }).now, /Move your phone closer\./);

// Doubts.

assert.match(
    plan({ text: "Milk [unclear]", unclear: ["the price"] }).now,
    /^Milk unclear\. I'm not sure about the price\.$/
);

const medicine = plan({
    text: "Take 2 tablets\nEXP 03/04/27", medicine: true, otherLanguage: true,
    dates: [{ text: "03/04/27", kind: "expiry" }]
}).now;

assert.equal(medicine.split("pharmacist").length, 2);
assert.match(medicine, /EXP 03 04 27\..*3 April or 4 March 2027/);
assert.match(medicine, /another language that I can't read\./);

assert.match(plan({}).now, /^I can't see any text\./);
assert.equal(
    plan({ otherLanguage: true }).now,
    "The text is in another language that I can't read."
);

// Only the dates, and nothing about safety.

const only = plan({
    text: "Yoghurt 500 g", dates: [{ text: "3 JAN 2026", kind: "expiry" }]
}, { only: "dates" }).now;

assert.equal(only, "The expiry date says 3 JAN 2026.");


assert.equal(rules.spell("Ab-1 x"), "A, B, dash, 1, space, X.");
assert.match(rules.spell("a".repeat(100)), /only the first part\.$/);
