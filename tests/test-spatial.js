const assert = require("node:assert/strict");

const load = require("./load");

const { VisionSpatial } = load("objects.js", "spatial.js");

const WIDTH = 640;
const HEIGHT = 480;

// A detection whose centre is at (x, y), as parts of the frame.

const detect = (x, y, options, name = "bottle") =>
    VisionSpatial.processDetections(
        [{
            class: name,
            score: 0.9,
            bbox: [x * WIDTH - 40, y * HEIGHT - 30, 80, 60]
        }],
        WIDTH,
        HEIGHT,
        options
    )[0];

const near = (actual, expected, message) =>
    assert.ok(Math.abs(actual - expected) < 1e-9, message);


// All nine positions, for both camera directions.

const PLACES = [0.17, 0.5, 0.83];
const COLUMNS = ["Left", "Centre", "Right"];
const ROWS = ["Upper", "Middle", "Lower"];

const PHRASES = [
    ["upper left", "centre, near the top", "upper right"],
    ["left", "centre", "right"],
    ["lower left", "centre, near the bottom", "lower right"]
];

ROWS.forEach((vertical, row) => {

    COLUMNS.forEach((direction, column) => {

        const plain = detect(PLACES[column], PLACES[row]);

        assert.equal(plain.direction, direction);
        assert.equal(plain.vertical, vertical);
        assert.equal(plain.position, PHRASES[row][column]);

        near(plain.offsetX, PLACES[column] * 2 - 1);
        near(plain.offsetY, 1 - PLACES[row] * 2);

        // Seen by a camera that points at the user.

        const mirrored =
            detect(PLACES[column], PLACES[row], { mirrored: true });

        assert.equal(mirrored.position, PHRASES[row][2 - column]);
        assert.equal(mirrored.vertical, vertical);

        near(mirrored.offsetX, -plain.offsetX);
        near(mirrored.offsetY, plain.offsetY);

        // The box moves too, and keeps its size.

        near(mirrored.bbox[0], WIDTH - plain.bbox[0] - 80);
        assert.deepEqual([...mirrored.bbox].slice(1), [...plain.bbox].slice(1));

    });

});


// Offsets stay inside -1 to 1.

assert.equal(detect(1.2, -0.2).offsetX, 1);
assert.equal(detect(1.2, -0.2).offsetY, 1);


// The edge between two zones. A zone is kept for 5% of the frame past
// each boundary, in both directions.

const BOUNDARIES = [
    [["Left", "Centre"], 1 / 3],
    [["Centre", "Right"], 2 / 3],
    [["Lower", "Middle"], 1 / 3],
    [["Middle", "Upper"], 2 / 3]
];

BOUNDARIES.forEach(([[before, after], place]) => {

    const settle = (at, current) => VisionSpatial.settleZone(
        at * 2 - 1, current, at < place ? before : after
    );

    assert.equal(settle(place + 0.049, before), before);
    assert.equal(settle(place + 0.051, before), after);
    assert.equal(settle(place - 0.049, after), after);
    assert.equal(settle(place - 0.051, after), before);

    // With nothing confirmed yet, the plain thirds apply.

    [null, undefined].forEach(nothing => {
        assert.equal(settle(place + 0.01, nothing), after);
        assert.equal(settle(place - 0.01, nothing), before);
    });

    // An object that shakes across the line never changes zone.

    let zone = before;

    for (let i = 0; i < 100; i++) {
        zone = settle(place + (i % 2 ? 0.04 : -0.04), zone);
        assert.equal(zone, before);
    }

});

// A jump straight across the frame is not held back.

assert.equal(VisionSpatial.settleZone(0.9, "Left", "Right"), "Right");


// A detector that scores differently brings its own threshold.

const weak = [{ class: "keys", score: 0.4, bbox: [10, 10, 50, 50] }];

assert.equal(VisionSpatial.processDetections(weak, WIDTH, HEIGHT).length, 0);
assert.equal(
    VisionSpatial.processDetections(weak, WIDTH, HEIGHT, { threshold: 0.35 }).length,
    1
);


// Gemini's boxes: y first, from 0 to 1000, for both camera directions.

const located = (box, mirrored) => VisionSpatial.processDetections(
    [VisionSpatial.fromGeminiBox(box, "charger", WIDTH, HEIGHT)],
    WIDTH, HEIGHT, { mirrored }
)[0];

// Near the top (y 50 to 150) and the right (x 800 to 1000) of the picture.

const upperRight = [50, 800, 150, 1000];

assert.deepEqual(
    [...VisionSpatial.fromGeminiBox(upperRight, "charger", WIDTH, HEIGHT).bbox],
    [512, 24, 128, 48]
);
assert.equal(located(upperRight, false).position, "upper right");
assert.equal(located(upperRight, true).position, "upper left");
assert.equal(located([800, 0, 1000, 200], false).position, "lower left");
assert.equal(located([800, 0, 1000, 200], true).position, "lower right");


// Spoken summaries. The middle row reads as it always has.

const summary = (...objects) => VisionSpatial.generateSpatialSummary(objects);

assert.equal(
    summary(detect(0.5, 0.5)),
    "Detected: bottle in the centre of the camera view."
);
assert.equal(
    summary(detect(0.17, 0.5, {}, "cell phone")),
    "Detected: phone on the left of the camera view."
);
assert.equal(
    summary(detect(0.83, 0.17)),
    "Detected: bottle at the upper right of the camera view."
);
assert.equal(
    summary(detect(0.5, 0.83)),
    "Detected: bottle in the centre, near the bottom of the camera view."
);
assert.equal(summary(), "No recognizable objects detected.");
