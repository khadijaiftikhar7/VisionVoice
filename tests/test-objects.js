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


// 47 objects for the first detector and 66 for the second, each in that
// detector's own spelling.

assert.equal(entries.length, 113);
assert.equal(new Set(entries.map(entry => entry.label)).size, 113);

const second = entries.filter(({ label }) => VisionObjects.needsSecond([label]));

assert.equal(second.length, 66);

const library = fs.readFileSync(
    path.join(__dirname, "../static/vendor/coco-ssd.min.js"), "utf8"
);

entries.filter(entry => !second.includes(entry)).forEach(({ label }) => {
    assert.ok(library.includes(`displayName:"${label}"`), label);
});

const { id2label } = JSON.parse(fs.readFileSync(path.join(
    __dirname, "../static/models/dfine_s_obj365/config.json"
), "utf8"));

const secondNames = Object.values(id2label);

// Every object, old or new, can be named by the second detector.

const reached = new Set(secondNames.map(VisionObjects.fromSecond));

entries.forEach(({ label }) => assert.ok(reached.has(label), label));

// Its names are spelt as the model spells them.

const listed = fs.readFileSync(
    path.join(__dirname, "../static/objects.js"), "utf8"
);

[...listed.matchAll(/^\s+\[.*\], \[(".*")\]\],?$/gm),
    ...listed.matchAll(/^\s+"[^"]+": \[(".*")\],?$/gm)]
    .filter(([line]) => !/"(bag|glass)":/.test(line))
    .forEach(([, names]) => JSON.parse(`[${names}]`).forEach(
        name => assert.ok(secondNames.includes(name), name)
    ));

// Things it knows that the app must never offer.

["Car", "Bus", "Bicycle", "Traffic Light", "Stop Sign", "Crosswalk Sign",
    "Gun", "Cigar/Cigarette", "None"].forEach(name => {
    assert.ok(secondNames.includes(name), name);
    assert.equal(VisionObjects.fromSecond(name), null, name);
});

["car", "gun", "cigarette", "crossing", "bus", "truck", "bicycle", "motorcycle", "traffic light", "stop sign"]
    .forEach(name => assert.equal(labelsFor(name), null, name));


// Every object by its spoken name, and as a plural.

entries.forEach(({ label, name }) => {
    assert.equal(labelsFor(name), label, name);
    assert.equal(labelsFor(name.toUpperCase()), label, name);
    if (!name.endsWith("s") && name !== "tablet") {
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
    "oven": ["cooker"],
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
    "sports ball": ["ball", "sports ball", "football", "basketball", "tennis ball"],
    "keys": ["key", "door key", "house key", "car key", "house keys"],
    "wallet": ["billfold"],
    "glasses": ["glasses", "spectacles", "eyeglasses", "reading glasses", "sunglasses", "pair of glasses"],
    "watch": ["wristwatch", "wrist watch", "watches"],
    "hat": ["cap"],
    "gloves": ["glove"],
    "face mask": ["mask"],
    "shoes": ["shoe", "sneakers", "sneaker", "trainers", "boots", "boot", "high heels", "pair of shoes"],
    "slippers": ["slipper", "sandals", "sandal", "flip flops"],
    "headphones": ["headphone", "head phones", "headset"],
    "earphones": ["earphone", "earbuds", "earbud", "ear buds"],
    "tablet": ["ipad", "tablet computer"],
    "extension cord": ["extension lead", "power strip", "extension board"],
    "speaker": ["loudspeaker"],
    "router": ["modem", "wifi router", "internet router"],
    "pen": ["pencil", "marker"],
    "pencil case": ["pencil box", "pencil pouch"],
    "notepad": ["note pad", "notepaper", "note paper"],
    "folder": ["file folder"],
    "tape": ["sticky tape", "scotch tape"],
    "ruler": ["tape measure", "measuring tape"],
    "soap": ["bar of soap"],
    "tissues": ["tissue", "napkin", "tissue box", "paper napkin"],
    "toilet paper": ["toilet roll"],
    "tap": ["faucet", "water tap"],
    "washing machine": ["washer", "tumble dryer"],
    "hanger": ["coat hanger", "clothes hanger"],
    "basket": ["laundry basket"],
    "plate": ["dinner plate"],
    "pot": ["cooking pot", "saucepan"],
    "kettle": ["electric kettle"],
    "teapot": ["tea pot"],
    "jug": ["water jug", "pitcher"],
    "stove": ["gas stove", "hob", "induction cooker"],
    "chopping board": ["cutting board"],
    "bread": ["loaf of bread"],
    "tomato": ["tomatoes"],
    "potato": ["potatoes"],
    "mango": ["mangoes"],
    "grapes": ["grape", "bunch of grapes"],
    "pillow": ["cushion"],
    "lamp": ["table lamp", "desk lamp"],
    "fan": ["electric fan"],
    "bin": ["trash can", "dustbin", "rubbish bin", "trash bin", "waste bin"],
    "box": ["storage box", "cardboard box"],
    "cupboard": ["cabinet", "shelf", "shelves"],
    "power outlet": ["outlet", "socket", "plug socket", "wall socket", "power socket"],
    "screwdriver": ["screw driver"],
    "wheelchair": ["wheel chair"]
};

Object.entries(ALIASES).forEach(([label, names]) => {
    names.forEach(name => assert.equal(labelsFor(name), label, name));
});


// No alias in objects.js is missing from the list above.

const source = fs.readFileSync(
    path.join(__dirname, "../static/objects.js"), "utf8"
);

[...source.matchAll(/^\s+\["([^"]+)", "[^"]+", \[([^\]]*)\]/gm)]
    .forEach(([, label, aliases]) => {
        [...aliases.matchAll(/"([^"]+)"/g)].forEach(([, alias]) => {
            assert.ok(ALIASES[label]?.includes(alias), `untested: ${alias}`);
            assert.equal(labelsFor(alias), label, alias);
        });
    });


// Words that fit two types. Glasses are spectacles, never a wine glass.
// Tablets are usually medicine, never a tablet computer.

assert.equal(labelsFor("bag"), "backpack or handbag");
assert.equal(labelsFor("bags"), "backpack or handbag");
assert.equal(labelsFor("glass"), "cup or wine glass");
assert.equal(labelsFor("backpack"), "backpack");
assert.equal(labelsFor("wine glasses"), "wine glass");
assert.equal(VisionObjects.fromSecond("Wine Glass"), "wine glass");
assert.equal(VisionObjects.fromSecond("Glasses"), "glasses");
assert.equal(labelsFor("tablets"), null);
assert.equal(labelsFor("socks"), null);


// What the text box shows while typing.

const shown = text => [...VisionObjects.search(text)]
    .flatMap(group => [...group.objects].map(object => object.name));

assert.equal(shown("").length, 113);
assert.deepEqual(shown("key"), ["keys", "keyboard"]);
assert.deepEqual(shown("  Sofa "), ["couch"]);
assert.deepEqual(shown("zebra"), []);
assert.ok(!shown("ring").includes("spring"));


// Spoken replies.

assert.equal(
    VisionObjects.describeUnsupported("socks"),
    "I can't find socks. " +
    "I can find things like a bottle, phone, keys or a chair."
);
assert.match(VisionObjects.describeUnsupported("charger"), /find a charger\./);
assert.match(VisionObjects.describeUnsupported("envelope"), /find an envelope\./);

const summary = VisionObjects.describeCategories();

assert.match(summary, /^I can find 113 kinds of object\./);
assert.equal(summary.split(" like ").length - 1, 8);
