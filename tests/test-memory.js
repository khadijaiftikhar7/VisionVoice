const assert = require("node:assert/strict");

const load = require("./load");

const MINUTE = 60000;
const HOUR = 60 * MINUTE;

const listeners = {};
const store = new Map();
const spoken = [];
let visible = [];

// load.js makes its own document, so events are passed on from here.

const document = {
    addEventListener: (type, listener) => { listeners[type] = listener; },
    getElementById: () => ({ addEventListener() {}, hidden: false })
};

const window = load(
    {
        document,
        speak: text => spoken.push(text),
        setText: () => {},
        sessionStorage: {
            getItem: key => store.get(key) ?? null,
            setItem: (key, value) => store.set(key, value),
            removeItem: key => store.delete(key)
        },
        VisionAR: { getObjects: () => visible, isActive: () => true }
    },
    "objects.js", "spatial.js", "relations.js", "memory.js"
);

const { VisionMemory, VisionSpatial } = window;

const { describeAge, toPlace, clean, describeSighting, createWatcher } =
    VisionMemory.rules;

const see = (...list) => VisionSpatial.processDetections(
    list.map(([label, ...bbox]) => ({ class: label, score: 0.9, bbox })), 640, 480
);

const PHONE = ["cell phone", 480, 200, 40, 60];
const LAPTOP = ["laptop", 250, 180, 160, 120];


// Times

assert.equal(describeAge(5000), "less than a minute ago");
assert.equal(describeAge(MINUTE), "one minute ago");
assert.equal(describeAge(2 * MINUTE), "two minutes ago");
assert.equal(describeAge(40 * MINUTE), "40 minutes ago");
assert.equal(describeAge(HOUR), "about an hour ago");
assert.equal(describeAge(5 * HOUR), "about five hours ago");


// Left, right, above and below are never kept

["left of", "right of", "above", "below"].forEach(relation =>
    assert.equal(toPlace({ relation, name: "the laptop" }), "near the laptop")
);

assert.equal(toPlace({ relation: "on", name: "the table" }), "on the table");
assert.equal(toPlace({ relation: "next to", name: "the book" }), "next to the book");
assert.equal(toPlace(null), null);


// Twelve hours at most, and nothing odd

assert.deepEqual(
    Object.keys(clean({
        cup: { time: 13 * HOUR },
        bowl: { time: HOUR },
        fork: { time: 15 * HOUR },
        spoon: { time: "x" },
        knife: null
    }, 14 * HOUR)),
    ["cup"]
);

assert.equal(Object.keys(clean(null, 0)).length, 0);


// "A phone", never "your phone"

assert.equal(
    describeSighting({ name: "phone", time: 0, place: "next to the book" }, 2 * MINUTE),
    "I last saw a phone two minutes ago, next to the book."
);

assert.equal(
    describeSighting({ name: "phone", time: 0, place: null }, 2 * MINUTE),
    "I last saw a phone two minutes ago, but there was nothing near it to describe the place."
);


// Three results in a row, and never a person

const watcher = createWatcher();
const labels = seen => Array.from(seen.map(sighting => sighting.label));

const scene = see(PHONE, LAPTOP, ["person", 0, 0, 200, 400]);

assert.deepEqual(labels(watcher.see(scene)), []);
assert.deepEqual(labels(watcher.see(scene)), []);
assert.deepEqual(labels(watcher.see(scene)).sort(), ["cell phone", "laptop"]);
assert.equal(
    watcher.see(scene).find(sighting => sighting.label === "cell phone").place,
    "near the laptop"
);
watcher.see([]);
assert.deepEqual(labels(watcher.see(scene)), []);


// The whole path, and what is stored

const detect = objects =>
    listeners["visionvoice:detections"]({ detail: { objects } });

assert.equal(
    VisionMemory.describeLastSeen("phone"),
    "I haven't seen a phone since you opened this page."
);

[1, 2, 3].forEach(() => detect(scene));

const answer = VisionMemory.describeLastSeen("phone");

assert.equal(answer, "I last saw a phone less than a minute ago, near the laptop.");

assert.equal(
    VisionMemory.describeForSearch({ labels: ["cell phone"] }),
    " I last saw one less than a minute ago, near the laptop."
);

const saved = store.get("visionvoice-sightings");

assert.ok(!/left|right|above|below|bbox|person|image/.test(saved), saved);
assert.deepEqual(
    Object.keys(JSON.parse(saved)["cell phone"]).sort(),
    ["name", "place", "time"]
);


// In view now, not known, only known while searching, and forgotten

visible = see(PHONE);
assert.equal(VisionMemory.describeLastSeen("phone"), "The phone is in view now, right.");
visible = [];

assert.equal(
    VisionMemory.describeLastSeen("charger"),
    "I can't recognise a charger, so I haven't noticed one."
);

assert.equal(
    VisionMemory.describeLastSeen("keys"),
    "I haven't seen keys since you opened this page. I only notice them while searching for them."
);

VisionMemory.forget();

assert.equal(spoken.pop(), "I have forgotten what I saw.");
assert.equal(store.size, 0);
assert.equal(
    VisionMemory.describeLastSeen("phone"),
    "I haven't seen a phone since you asked me to forget."
);
