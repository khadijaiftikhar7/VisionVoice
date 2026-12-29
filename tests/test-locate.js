const assert = require("node:assert/strict");

const load = require("./load");

const element = { addEventListener() {} };

const { VisionLocate, VisionSpatial } = load(
    { document: { addEventListener() {}, getElementById: () => element } },
    "objects.js", "spatial.js", "locate.js"
);

const say = (name, box, mirrored = false) => VisionLocate.describeResult(
    name,
    box && VisionSpatial.processDetections(
        [VisionSpatial.fromGeminiBox(box, name, 640, 480)], 640, 480, { mirrored }
    )[0]
);

// Boxes are [ymin, xmin, ymax, xmax].

assert.equal(say("charger", [800, 0, 1000, 200]), "I think the charger is lower left.");
assert.equal(say("charger", [800, 0, 1000, 200], true), "I think the charger is lower right.");
assert.equal(say("socks", [400, 800, 600, 1000]), "I think the socks are on the right.");
assert.equal(say("charger", [400, 400, 600, 600]), "I think the charger is in the centre.");
assert.equal(
    say("charger", [0, 400, 200, 600]),
    "I think the charger is in the centre, near the top."
);
assert.equal(
    say("charger"),
    "I don't see a charger in this picture. Turn a little and say look again."
);
