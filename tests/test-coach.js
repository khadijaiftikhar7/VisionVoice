const assert = require("node:assert/strict");

const load = require("./load");

const { VisionCoach, VisionSpatial } =
    load("objects.js", "spatial.js", "coach.js");

const {
    measure,
    findPictureProblem,
    getCutOffSides,
    findFramingProblem,
    describeStart,
    describePicture,
    describePerson,
    createTipGate
} = VisionCoach.rules;


// ======================================
// THE PICTURE
// ======================================

const SIZE = { width: 160, height: 120 };

// A grey picture from a function of x and y.

const picture = shade => {

    const grey = new Uint8Array(SIZE.width * SIZE.height);

    for (let i = 0; i < grey.length; i++) {
        grey[i] = shade(i % SIZE.width, Math.floor(i / SIZE.width));
    }

    return grey;

};

const read = (grey, previous) => measure(grey, SIZE.width, previous);

const problem = (grey, previous, best) =>
    findPictureProblem(read(grey, previous), best);

const squares = (dark, light, offset = 0) => (x, y) =>
    (Math.floor((x + offset) / 10) + Math.floor(y / 10)) % 2 ? light : dark;

const room = picture(squares(70, 180));

assert.equal(problem(room, room), null);
assert.equal(problem(picture(() => 3)), "covered");
assert.equal(problem(picture(squares(5, 50))), "dark");
assert.equal(problem(picture(squares(190, 255))), "bright");
assert.equal(problem(picture(squares(70, 180, 5)), room), "moving");

// One lamp in a black room is dark, not covered and not fine.

assert.equal(
    problem(picture((x, y) => x < 32 ? 250 : 8)),
    "dark"
);

// The camera adjusting its own brightness is not movement.

const brighter = picture(squares(95, 205));

assert.ok(read(brighter, room).change < 1);
assert.equal(problem(brighter, room), null);

// Blur is judged against the best recent picture. Dimmer light is not blur.

const blurred = picture((x, y) => {

    let total = 0;

    for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -4; dy <= 4; dy++) {
            total += squares(70, 180)(x + dx + 20, y + dy + 20);
        }
    }

    return total / 81;

});

const best = read(room).sharpness;

assert.equal(problem(blurred, blurred, best), "blurry");
assert.equal(problem(blurred, blurred, read(blurred).sharpness), null);
assert.equal(problem(picture(squares(60, 110)), null, best), null);

// A plain wall has nothing to judge sharpness by.

assert.equal(problem(picture(() => 120), null, best), null);

// The most important problem wins.

const reading = {
    brightness: 5, spread: 2, blackShare: 1, whiteShare: 0,
    sharpness: 0, change: 50
};

assert.equal(findPictureProblem(reading, 1), "covered");
assert.equal(findPictureProblem({ ...reading, spread: 20 }, 1), "dark");
assert.equal(findPictureProblem(
    { ...reading, brightness: 230, spread: 20, blackShare: 0 }, 1
), "bright");
assert.equal(findPictureProblem(
    { ...reading, brightness: 100, spread: 20, blackShare: 0 }, 1
), "moving");


// ======================================
// FRAMING
// Boxes start as the camera sees them and go through spatial.js, which
// flips them for a camera that points at the user.
// ======================================

const WIDTH = 640;
const HEIGHT = 480;

const BOXES = {
    middle: [270, 190, 100, 100],
    left: [0, 190, 100, 100],
    right: [540, 190, 100, 100],
    top: [270, 0, 100, 100],
    bottom: [270, 380, 100, 100],
    corner: [0, 380, 100, 100],
    wide: [0, 190, 640, 100],
    small: [300, 200, 20, 30],
    person: [170, 60, 300, 420]
};

const scene = (facing, ...things) => ({
    objects: VisionSpatial.processDetections(
        things.map(([name, box]) => ({
            class: name, score: 0.9, bbox: BOXES[box] ?? box
        })),
        WIDTH,
        HEIGHT,
        { mirrored: facing === "user" }
    ),
    width: WIDTH,
    height: HEIGHT,
    facing
});

const bottleTarget = {
    label: "bottle",
    name: "bottle",
    matches: object => object.label === "bottle"
};

const advice = (facing, target, ...things) =>
    findFramingProblem({ ...scene(facing, ...things), target });

assert.deepEqual([...getCutOffSides(BOXES.middle, WIDTH, HEIGHT)], []);
assert.deepEqual(
    [...getCutOffSides(BOXES.corner, WIDTH, HEIGHT)], ["left", "bottom"]
);


// Pointing away: move the camera towards the missing part.

const AWAY = {
    left: "Move the camera left.",
    right: "Move the camera right.",
    top: "Move the camera up.",
    bottom: "Move the camera down.",
    corner: "Move back a little. The bottle is too close.",
    wide: "Move back a little. The bottle is too close.",
    middle: null,
    small: "Move closer to the bottle."
};

// Pointing at the user. The left of the camera's picture is the user's
// right, so a bottle there has to go to the user's left.

const AT_USER = {
    left: "Move the bottle to your left.",
    right: "Move the bottle to your right.",
    top: "Move the bottle down a little.",
    bottom: "Move the bottle up a little.",
    corner: "Move the bottle away from the camera a little. It's too close.",
    wide: "Move the bottle away from the camera a little. It's too close.",
    middle: null,
    small: "Move the bottle closer to the camera."
};

Object.keys(AWAY).forEach(place => {

    assert.equal(
        advice("environment", bottleTarget, ["bottle", place]), AWAY[place]
    );

    assert.equal(
        advice("user", bottleTarget, ["bottle", place]), AT_USER[place]
    );

    // The same without a search, except that small is fine.

    const expected = words => place === "small" ? null : words;

    assert.equal(
        advice("environment", null, ["bottle", place]),
        expected(AWAY[place])
    );

    assert.equal(
        advice("user", null, ["person", "person"], ["bottle", place]),
        expected(AT_USER[place])
    );

});


// The user themselves.

const PERSON = {
    left: "Move a little to your left.",
    right: "Move a little to your right.",
    top: "Move back a little. You are too close.",
    bottom: null,
    corner: "Move a little to your left.",
    wide: "Move back a little. You are too close.",
    middle: null
};

Object.entries(PERSON).forEach(([place, words]) =>
    assert.equal(advice("user", null, ["person", place]), words, place)
);

const NO_PERSON = "I can't see you yet. Come in front of the camera.";

assert.equal(advice("user", null), NO_PERSON);
assert.equal(advice("user", null, ["chair", "middle"]), NO_PERSON);

// Nobody is needed when the camera points away, or during a search.

assert.equal(advice("environment", null), null);
assert.equal(advice("user", bottleTarget, ["chair", "left"]), null);


// Large furniture is always cut off, and streets are not our business.

assert.equal(advice("environment", null, ["bed", "wide"]), null);
assert.equal(advice("environment", null, ["dining table", "corner"]), null);
assert.equal(advice("environment", null, ["car", "wide"]), null);
assert.equal(advice("environment", null, ["person", "left"]), null);

// One thing fully in view is enough, unless another is being looked for.

assert.equal(
    advice("environment", null, ["bottle", "left"], ["cup", "middle"]), null
);
assert.equal(
    advice("environment", bottleTarget, ["bottle", "left"], ["cup", "middle"]),
    "Move the camera left."
);


// ======================================
// SENTENCES
// ======================================

const start = (facing, pictureProblem, ...things) => {

    const view = scene(facing, ...things);

    return describeStart({
        problem: pictureProblem,
        objects: view.objects,
        facing,
        tip: findFramingProblem(view)
    });

};

assert.equal(
    start("environment", null, ["bottle", "middle"], ["laptop", "small"]),
    "Camera on. I can see a bottle and a laptop."
);
assert.equal(
    start("environment", null),
    "Camera on. I can't see any objects yet. Turn slowly, or move back a little."
);
assert.equal(
    start("environment", "dark"),
    "Camera on, but it's too dark. Turn on a light."
);
assert.equal(
    start("environment", "covered"),
    "Camera on, but the camera may be covered."
);
assert.equal(start("environment", "moving"), "Camera on. Hold still.");
assert.equal(
    start("environment", null, ["bottle", "left"]),
    "Camera on. I can see a bottle. Move the camera left."
);
assert.equal(
    start("user", null),
    `Camera on. ${NO_PERSON}`
);
assert.equal(
    start("user", null, ["chair", "middle"]),
    `Camera on. I can see a chair, but ${NO_PERSON}`
);
assert.equal(
    start("user", null, ["bottle", "middle"], ["person", "person"]),
    "Camera on. I can see you and a bottle."
);
assert.equal(
    start(
        "environment", null,
        ["cup", "middle"], ["cup", "small"], ["book", "small"],
        ["scissors", "small"], ["apple", "small"]
    ),
    "Camera on. I can see a cup, a book, scissors and other things."
);

// The detector is still loading.

assert.match(
    describeStart({ problem: null, objects: null, facing: "user", tip: null }),
    /^Camera on\. The picture is clear, but I can't check for objects yet\.$/
);


// "Check my camera"

const check = (facing, target, ...things) => {

    const view = scene(facing, ...things);

    return describePicture({
        problem: null,
        objects: view.objects,
        facing,
        tip: findFramingProblem({ ...view, target }),
        target
    });

};

assert.equal(
    check("environment", null, ["bottle", "middle"]),
    "The picture is good. I can see a bottle."
);
assert.match(check("environment", null), /^I can't see any objects yet\./);
assert.equal(
    check("environment", bottleTarget, ["cup", "middle"]),
    "The picture is clear, but I can't see the bottle yet."
);
assert.equal(
    check("user", bottleTarget, ["person", "person"]),
    "The picture is clear, but I can't see the bottle yet. " +
    "If you have it, hold it up in front of you, in the middle."
);


// "Am I in the frame?"

const inFrame = (facing, ...things) => {

    const view = scene(facing, ...things);

    return describePerson({
        problem: null,
        objects: view.objects,
        facing,
        tip: findFramingProblem(view)
    });

};

assert.equal(
    inFrame("user", ["person", "person"]),
    "Yes, I can see you in the centre of the picture."
);
assert.equal(
    inFrame("user", ["person", [20, 60, 150, 420]]),
    "Yes, I can see you on the right of the picture."
);
assert.equal(
    inFrame("user", ["person", "left"]),
    "I can see part of you. Move a little to your left."
);
assert.equal(inFrame("user"), NO_PERSON);
assert.match(
    inFrame("user", ["person", "middle"], ["person", "small"]),
    /^I can see 2 people, so I can't tell/
);
assert.match(inFrame("environment", ["person", "middle"]), /point away from you/);


// ======================================
// WHEN A TIP IS SPOKEN
// ======================================

// Runs a gate four times a second. Each step is [tip, milliseconds].

const run = (steps, allowed = () => true) => {

    const gate = createTipGate();

    const said = [];

    let now = 0;

    steps.forEach(([tip, duration]) => {

        for (const end = now + duration; now < end; now += 250) {

            const spoken = gate.next(tip, now, allowed(now));

            if (spoken) {
                said.push([spoken, now]);
            }

        }

    });

    return said;

};

// Half a second first, then once only.

assert.deepEqual(run([["Dark", 250]]), []);
assert.deepEqual(run([["Dark", 20000]]), [["Dark", 500]]);

// Flicker is not a problem that has lasted.

assert.deepEqual(
    run(Array.from({ length: 40 }, (_, i) => [i % 2 ? "Dark" : null, 250])),
    []
);

// A short gap does not make it a new problem. A real one does.

assert.equal(run([["Dark", 6000], [null, 250], ["Dark", 6000]]).length, 1);
assert.equal(run([["Dark", 6000], [null, 1000], ["Dark", 6000]]).length, 2);

// Four seconds apart, and three at most.

const changing = run(
    Array.from({ length: 30 }, (_, i) => [i % 2 ? "Dark" : "Hold still", 1000])
);

assert.equal(changing.length, 3);
assert.ok(changing[1][1] - changing[0][1] >= 4000);
assert.ok(changing[2][1] - changing[1][1] >= 4000);

// It waits for other speech to end, and is not lost.

assert.deepEqual(
    run([["Dark", 6000]], now => now >= 3000), [["Dark", 3000]]
);

// A tip said by something else is not repeated.

const gate = createTipGate();

gate.record("Dark", 0);

for (let now = 0; now < 10000; now += 250) {
    assert.equal(gate.next("Dark", now), null);
}

assert.equal(gate.current(), "Dark");


// Starting again forgets an earlier good picture, but not the gap.

const again = createTipGate();

for (let now = 0; now <= 1000; now += 250) {
    again.next(null, now);
}

assert.equal(again.current(), null);

again.restart();
again.record("Dark", 1000);

assert.equal(again.next("Blurred", 1250), null);
assert.equal(again.current(), undefined);
assert.equal(again.next("Blurred", 2000), null);
assert.equal(again.next("Blurred", 5000), "Blurred");
