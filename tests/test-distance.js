const assert = require("node:assert/strict");

const load = require("./load");

const root = { dataset: { cameraFacing: "environment" } };

const listeners = {};

const { VisionDistance, VisionObjects, VisionSpatial } = load(
    {
        document: {
            documentElement: root,
            addEventListener: (type, listener) => { listeners[type] = listener; },
            getElementById: () => null
        },
        localStorage: { getItem: () => null }
    },
    "objects.js", "spatial.js", "distance.js"
);

const { USUAL_FOCAL, estimate, getBand, createTracker, describeBand, compare, calibrate } =
    VisionDistance.rules;

const near = (actual, expected, allowed = 0.5) =>
    assert.ok(Math.abs(actual - expected) <= allowed, `${actual} is not ${expected}`);


// 70 degrees across 640 pixels

near(USUAL_FOCAL * 640, 457, 1);


// A 23 cm bottle, one metre away, is 105 pixels high

const box = (label, x, y, width, height) => ({ label, bbox: [x, y, width, height] });

const bottle = estimate(box("bottle", 300, 150, 40, 23 * USUAL_FOCAL * 640 / 100), 640, 480);

near(bottle.distance, 100);
assert.ok(bottle.low < 75 && bottle.high > 135);


// The same picture at a higher resolution gives the same distance

near(estimate(box("bottle", 900, 450, 120, 3 * 23 * USUAL_FOCAL * 640 / 100), 1920, 1440).distance, 100);


// Upright things by height, others by the longest side, thin ones at an angle

assert.equal(
    estimate(box("cup", 300, 200, 90, 50), 640, 480).distance,
    estimate(box("cup", 300, 200, 40, 50), 640, 480).distance
);

assert.equal(
    estimate(box("cell phone", 300, 200, 90, 45), 640, 480).distance,
    estimate(box("cell phone", 300, 200, 45, 90), 640, 480).distance
);

near(
    estimate(box("pen", 300, 200, 60, 80), 640, 480).distance,
    estimate(box("pen", 300, 200, 100, 1), 640, 480).distance
);


// Cut off at any edge, or of no usual size: no distance

[
    [0, 200, 50, 100], [595, 200, 45, 100], [300, 2, 50, 100], [300, 380, 50, 100]
].forEach(bbox => assert.equal(estimate({ label: "bottle", bbox }, 640, 480), null));

[
    "tv", "couch", "dining table", "potted plant", "vase", "umbrella", "clock",
    "handbag", "suitcase", "sports ball", "teddy bear", "cake", "pizza",
    "person", "cat", "dog", "wallet", "shoes"
].forEach(label => assert.equal(VisionObjects.getSize(label), null, label));


// Every size is for an object in the list, and in the right order

VisionObjects.categories.flatMap(category => category.objects).forEach(({ label }) => {
    const size = VisionObjects.getSize(label);
    assert.ok(!size || size.smallest < size.usual && size.usual < size.largest, label);
});


// Bands, and staying in one near its edge

[[20, "near"], [59, "near"], [61, "metre"], [139, "metre"], [141, "steps"], [299, "steps"], [301, "far"]]
    .forEach(([distance, band]) => assert.equal(getBand(distance), band, distance));

assert.equal(getBand(64, "near"), "near");
assert.equal(getBand(67, "near"), "metre");
assert.equal(getBand(56, "metre"), "metre");
assert.equal(getBand(53, "metre"), "near");
assert.equal(getBand(320, "steps"), "steps");
assert.equal(getBand(400, "near"), "far");


// The middle of the last five, after at least three, and again after a cut-off

const at = distance => ({ distance, low: distance * 0.8, high: distance * 1.3 });

const tracker = createTracker();

assert.equal(tracker.add(at(50)), null);
assert.equal(tracker.add(at(50)), null);
assert.equal(tracker.add(at(50)).band, "near");
assert.equal(tracker.add(at(900)).band, "near");
assert.equal(tracker.add(at(900)).band, "near");
assert.equal(tracker.add(at(900)).band, "far");
assert.equal(tracker.add(null), null);
assert.equal(tracker.add(at(50)), null);


// Words for both camera directions. Never "within reach" of the camera.

assert.equal(describeBand("near", "environment"), "within reach");
assert.equal(describeBand("metre", "environment"), "about a metre away");
assert.equal(describeBand("near", "user"), "close to the screen");
assert.equal(describeBand("metre", "user"), "about a metre from the screen");


// Which is closer, or not sure

const range = (distance, low, high) => ({ distance, low, high });

assert.equal(compare(range(50, 40, 60), range(100, 80, 120)), "first");
assert.equal(compare(range(100, 80, 120), range(50, 40, 60)), "second");
assert.equal(compare(range(50, 40, 60), range(55, 45, 65)), null);
assert.equal(compare(range(50, 20, 150), range(100, 40, 200)), null);


// Calibration gives back the camera it was made with

near(calibrate(0.9 * 640 * 23 / 100, 23, 100, 640, 480), 0.9, 1e-9);


// Whole answers

const show = (...list) => {
    const objects = VisionSpatial.processDetections(
        list.map(([label, ...bbox]) => ({ class: label, score: 0.9, bbox })), 640, 480
    );
    for (let i = 0; i < 5; i++) {
        listeners["visionvoice:detections"]({ detail: { objects, width: 640, height: 480 } });
    }
    return objects;
};

const find = (objects, label) => objects.find(object => object.label === label);

let view = show(["bottle", 60, 250, 80, 200], ["cup", 450, 200, 20, 20]);

assert.equal(
    VisionDistance.describeDistance(find(view, "bottle")),
    "The bottle is within reach, lower left."
);
assert.equal(
    VisionDistance.describeClosest(view),
    "The bottle looks closest, within reach, lower left."
);
assert.equal(
    VisionDistance.describeCloser(find(view, "cup"), find(view, "bottle")),
    "The bottle looks closer."
);

root.dataset.cameraFacing = "user";
assert.equal(
    VisionDistance.describeDistance(find(view, "bottle")),
    "The bottle is close to the screen, lower left."
);
root.dataset.cameraFacing = "environment";

view = show(["couch", 100, 200, 300, 200], ["bottle", 5, 100, 80, 200]);
assert.match(VisionDistance.describeDistance(find(view, "couch")), /don't know its size/);
assert.match(VisionDistance.describeDistance(find(view, "bottle")), /outside the picture/);
assert.match(VisionDistance.describeClosest(view), /can't judge/);

view = show(["bottle", 100, 200, 40, 110], ["cup", 300, 200, 45, 50]);
assert.match(VisionDistance.describeCloser(...view), /can't tell/);
