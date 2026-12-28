const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const load = require("./load");

const { VisionObjects } = load("objects.js");

const entries = VisionObjects.categories.flatMap(group => group.objects);

const labelsFor = name => {
    const target = VisionObjects.resolve(name);
    return target && [...target.labels].join(" or ");
};


// The 47 objects, in the detector's own spelling.

assert.equal(entries.length, 47);
assert.equal(new Set(entries.map(entry => entry.label)).size, 47);

const library = fs.readFileSync(
    path.join(__dirname, "../static/vendor/coco-ssd.min.js"), "utf8"
);

entries.forEach(({ label }) => {
    assert.ok(library.includes(`displayName:"${label}"`), label);
});

["car", "bus", "truck", "bicycle", "motorcycle", "traffic light", "stop sign"]
    .forEach(name => assert.equal(labelsFor(name), null, name));


// Every object by its spoken name, and as a plural.

entries.forEach(({ label, name }) => {
    assert.equal(labelsFor(name), label, name);
    assert.equal(labelsFor(name.toUpperCase()), label, name);
    if (!name.endsWith("s")) {
        assert.equal(labelsFor(`${name}s`), label, `${name}s`);
    }
});


// Every other name.

const ALIASES = {
    "backpack": ["rucksack", "school bag"],
    "handbag": ["hand bag", "purse", "purses"],
    "suitcase": ["luggage", "travel bag"],
    "book": ["notebook"],
    "scissors": ["pair of scissors"],
    "toothbrush": ["tooth brush", "toothbrushes"],
    "hair drier": ["hair dryer", "hair drier", "hairdryer", "hairdrier", "blow dryer"],
    "clock": ["wall clock", "alarm clock"],
    "cell phone": ["phone", "cell phone", "cellphone", "mobile", "mobile phone", "smartphone"],
    "laptop": ["computer", "laptop computer"],
    "mouse": ["computer mouse"],
    "keyboard": ["computer keyboard"],
    "remote": ["remote control", "tv remote"],
    "tv": ["tv", "t v", "television", "telly", "monitor"],
    "bottle": ["water bottle"],
    "cup": ["mug", "mugs", "coffee cup", "tea cup", "coffee mug"],
    "knife": ["knives"],
    "spoon": ["teaspoon", "tablespoon"],
    "wine glass": ["wine glasses"],
    "microwave": ["microwave oven"],
    "oven": ["cooker", "stove"],
    "sink": ["wash basin", "washbasin"],
    "refrigerator": ["fridge", "refrigerator", "freezer"],
    "sandwich": ["sandwiches"],
    "chair": ["seat"],
    "couch": ["sofa", "settee", "couches"],
    "dining table": ["table", "dining table", "desk"],
    "potted plant": ["plant", "potted plant", "house plant", "houseplant", "pot plant"],
    "vase": ["flower vase"],
    "bench": ["benches"],
    "person": ["people", "someone", "somebody", "anyone", "man", "woman", "child"],
    "cat": ["kitten"],
    "dog": ["puppy", "puppies"],
    "teddy bear": ["teddy", "soft toy"],
    "sports ball": ["ball", "sports ball", "football", "basketball", "tennis ball"]
};

Object.entries(ALIASES).forEach(([label, names]) => {
    names.forEach(name => assert.equal(labelsFor(name), label, name));
});


// No alias in objects.js is missing from the list above.

const source = fs.readFileSync(
    path.join(__dirname, "../static/objects.js"), "utf8"
);

[...source.matchAll(/^\s+\["([^"]+)", "[^"]+", \[(.*)\]\]/gm)]
    .forEach(([, label, aliases]) => {
        [...aliases.matchAll(/"([^"]+)"/g)].forEach(([, alias]) => {
            assert.ok(ALIASES[label]?.includes(alias), `untested: ${alias}`);
            assert.equal(labelsFor(alias), label, alias);
        });
    });


// Words that fit two types, and spectacles.

assert.equal(labelsFor("bag"), "backpack or handbag");
assert.equal(labelsFor("bags"), "backpack or handbag");
assert.equal(labelsFor("glass"), "cup or wine glass");
assert.equal(labelsFor("backpack"), "backpack");
assert.equal(labelsFor("glasses"), null);


// Spoken replies.

assert.equal(
    VisionObjects.describeUnsupported("keys"),
    "I can't find keys yet. " +
    "I can find things like a bottle, phone, bag or chair."
);
assert.match(VisionObjects.describeUnsupported("wallet"), /find a wallet yet/);
assert.match(VisionObjects.describeUnsupported("envelope"), /find an envelope yet/);
assert.match(VisionObjects.describeUnsupported("glasses"), /find glasses yet/);

const summary = VisionObjects.describeCategories();

assert.match(summary, /^I can find 47 kinds of object\./);
assert.equal(summary.split(" like ").length - 1, 6);
