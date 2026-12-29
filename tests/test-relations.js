const assert = require("node:assert/strict");

const load = require("./load");

const { VisionRelations, VisionSpatial } =
    load("objects.js", "spatial.js", "relations.js");

const { describeRelation, describeNearby, createSteady } = VisionRelations;

// Each object is [label, x, y, width, height] in a 640 by 480 picture.

const see = (list, mirrored = false) => VisionSpatial.processDetections(
    list.map(([label, ...bbox]) => ({ class: label, score: 0.9, bbox })),
    640, 480, { mirrored }
);

// What is said about the first object in the list.

const relate = (list, mirrored) => {
    const objects = see(list, mirrored);
    const target = objects.find(object => object.label === list[0][0]);
    return describeRelation(target, objects)?.text ?? null;
};

const LAPTOP = ["laptop", 250, 180, 160, 120];


// Every relation

assert.equal(relate([["bottle", 480, 200, 40, 90], LAPTOP]), "right of the laptop");
assert.equal(relate([["bottle", 120, 200, 40, 90], LAPTOP]), "left of the laptop");
assert.equal(relate([["bottle", 300, 20, 40, 90], LAPTOP]), "above the laptop");
assert.equal(relate([["bottle", 300, 370, 40, 90], LAPTOP]), "below the laptop");
assert.equal(relate([["bottle", 420, 200, 40, 90], LAPTOP]), "next to the laptop");
assert.equal(
    relate([["bottle", 300, 200, 40, 90], ["dining table", 100, 250, 450, 200]]),
    "on the table"
);


// Left and right turn round with a camera that points at the user. The rest
// does not.

assert.equal(relate([["bottle", 480, 200, 40, 90], LAPTOP], true), "left of the laptop");
assert.equal(relate([["bottle", 300, 20, 40, 90], LAPTOP], true), "above the laptop");


// "On" needs a surface, a large one, and the bottom of the object inside it

assert.equal(relate([["bottle", 300, 200, 40, 90], ["refrigerator", 200, 50, 250, 400]]), null);
assert.equal(relate([["laptop", 200, 200, 200, 150], ["dining table", 180, 180, 240, 200]]), null);
assert.equal(
    relate([["bottle", 300, 20, 40, 90], ["dining table", 100, 250, 450, 200]]),
    "above the table"
);


// No landmark, too far, and never a person, a pet or another of the same

assert.equal(relate([["bottle", 300, 200, 40, 90]]), null);
assert.equal(relate([["bottle", 10, 10, 40, 90], ["cup", 580, 400, 40, 40]]), null);

["person", "cat", "dog"].forEach(label =>
    assert.equal(relate([["bottle", 420, 200, 40, 90], [label, 250, 180, 160, 120]]), null, label)
);

assert.equal(relate([["bottle", 420, 200, 40, 90], ["bottle", 470, 200, 40, 91]]), null);


// Large steady things come before a nearer cup, and "next to the laptop"
// before "on the table"

assert.equal(
    relate([["bottle", 480, 200, 40, 90], ["cup", 525, 220, 40, 40], LAPTOP]),
    "right of the laptop"
);

assert.equal(
    relate([["bottle", 420, 200, 40, 90], ["dining table", 100, 220, 500, 250], LAPTOP]),
    "next to the laptop"
);

assert.equal(relate([["bottle", 420, 200, 40, 90], ["cup", 465, 220, 40, 40]]), "next to the cup");


// Several chairs

assert.equal(
    relate([["backpack", 200, 200, 80, 90], ["chair", 290, 180, 90, 150], ["chair", 500, 180, 90, 150]]),
    "next to a chair"
);


// Never in front of or behind

const words = new Set();

for (let x = 0; x < 600; x += 40) {
    for (let y = 0; y < 390; y += 30) {
        words.add((relate([["bottle", x, y, 40, 90], LAPTOP]) ?? "none").replace(" the laptop", ""));
    }
}

assert.deepEqual(
    [...words].sort(),
    ["above", "below", "left of", "next to", "none", "right of"]
);


// What is near something: three at most, nearest first, no people

const desk = see([
    LAPTOP,
    ["mouse", 420, 260, 30, 20],
    ["cup", 480, 220, 40, 40],
    ["person", 300, 0, 300, 480],
    ["book", 100, 220, 60, 60],
    ["bottle", 60, 200, 30, 90]
]);

const about = label => describeNearby(desk.find(object => object.label === label), desk);

assert.equal(
    about("laptop"),
    "A mouse is next to the laptop, a cup is right of it and a book is left of it."
);

assert.equal(
    describeNearby(see([LAPTOP])[0], see([LAPTOP])),
    "I can't see anything I know near the laptop."
);


// Trusted only after three in a row, and kept until another is confirmed

const settle = createSteady();
const right = { text: "right of the laptop" };
const next = { text: "next to the laptop" };

assert.equal(settle(right), null);
assert.equal(settle(right), null);
assert.equal(settle(next), null);
assert.equal(settle(right), null);
assert.equal(settle(right), null);
assert.equal(settle(right), right);
assert.equal(settle(next), right);
assert.equal(settle(next), right);
assert.equal(settle(next), next);
settle(null);
settle(null);
assert.equal(settle(null), null);
