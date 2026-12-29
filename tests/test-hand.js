const assert = require("node:assert/strict");

const load = require("./load");

const { VisionHand, VisionSpatial } = load(
    {
        document: {
            addEventListener() {},
            getElementById: () => null
        }
    },
    "objects.js", "spatial.js", "hand.js"
);

const {
    getHandPoint, estimateHandDistance, getGuidance, describeMove,
    hasCameraMoved, createHold, createTalker, refuse
} = VisionHand.rules;

const WIDTH = 640;
const HEIGHT = 480;

const VIEWS = {
    away: { facing: "environment", looking: "level", width: WIDTH },
    user: { facing: "user", looking: "level", width: WIDTH }
};


// The point between thumb and index finger

const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
points[4] = { x: 100, y: 200 };
points[8] = { x: 140, y: 180 };

assert.equal(getHandPoint(points).x, 120);
assert.equal(getHandPoint(points).y, 190);


// Four directions from raw camera pictures, for both camera directions. The
// object and the hand both go through spatial.js, once.

const guide = (handX, handY, facing) => {

    const mirrored = facing === "user";

    const [object] = VisionSpatial.processDetections(
        [{ class: "bottle", score: 0.9, bbox: [300, 200, 40, 80] }],
        WIDTH, HEIGHT, { mirrored }
    );

    return getGuidance(
        VisionSpatial.turnPoint({ x: handX, y: handY }, WIDTH, mirrored),
        object, VIEWS[mirrored ? "user" : "away"]
    );

};

[
    [100, 240, "right", "left"],
    [550, 240, "left", "right"],
    [320, 40, "down", "down"],
    [320, 450, "up", "up"]
].forEach(([x, y, away, user]) => {
    assert.equal(guide(x, y, "environment").direction, away);
    assert.equal(guide(x, y, "user").direction, user);
});


// The larger gap first, then the other one

assert.equal(guide(100, 100, "environment").direction, "right");
assert.equal(guide(250, 30, "environment").direction, "down");
assert.equal(guide(318, 100, "environment").direction, "down");
assert.equal(guide(200, 238, "environment").direction, "right");


// Closer is closer

assert.ok(
    guide(280, 240, "environment").closeness >
    guide(100, 240, "environment").closeness
);


// Over it. Harder to enter than to leave.

const target = { bbox: [300, 200, 100, 200] };

const at = (x, previous, extra = {}) => getGuidance(
    { x, y: 300, ...extra.hand }, { ...target, ...extra.target },
    extra.view ?? VIEWS.away, previous
).state;

assert.equal(at(350), "over");
assert.equal(at(395), "moving");
assert.equal(at(395, "over"), "over");
assert.equal(at(415, "over"), "moving");


// Reach further: only when the hand is clearly nearer than the object could
// be, and never with a camera that points at the user

const far = { hand: { distance: 40 }, target: { low: 80 } };

assert.equal(at(350, null, far), "further");
assert.equal(at(350, null, { ...far, hand: { distance: 70 } }), "over");
assert.equal(at(350, null, { ...far, target: {} }), "over");
assert.equal(at(350, null, { ...far, view: VIEWS.user }), "over");


// A palm seen 50 cm away, and turned to the side

const palm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
palm[0] = { x: 0, y: 87 };
palm[5] = { x: 0, y: 0 };
palm[17] = { x: 20, y: 12 };

assert.ok(Math.abs(estimateHandDistance(palm, 457) - 50) < 6);


// Words, for both views and both camera directions

const say = (direction, looking, facing) =>
    describeMove(direction, { looking, facing });

["environment", "user"].forEach(facing => {
    assert.equal(say("left", "level", facing), "Left.");
    assert.equal(say("right", "down", facing), "Right.");
    assert.equal(say("up", "level", facing), "Up a little.");
    assert.equal(say("down", "level", facing), "Down a little.");
});

assert.equal(say("up", "down", "environment"), "Further away.");
assert.equal(say("down", "down", "environment"), "Closer to you.");

// On a laptop the top of the picture is the user's side of the table.

assert.equal(say("up", "down", "user"), "Closer to you.");
assert.equal(say("down", "down", "user"), "Further away.");


// Camera movement, a hand, and the camera changing its brightness

const GREY = 48;

const scene = (shift = 0, change = () => 0) => Uint8Array.from(
    { length: GREY * 36 },
    (_, i) => {
        const x = i % GREY;
        const y = Math.floor(i / GREY);
        return 100 + 60 * Math.sin((x + shift) * 0.7) * Math.cos(y * 0.5) + change(x, y);
    }
);

assert.equal(hasCameraMoved(scene(), scene(), GREY), false);
assert.equal(hasCameraMoved(scene(), scene(3), GREY), true);
assert.equal(hasCameraMoved(scene(), scene(0, () => 25), GREY), false);
assert.equal(
    hasCameraMoved(scene(), scene(0, (x, y) => x < 16 && y > 12 ? 80 : 0), GREY),
    false
);


// A hidden object is remembered for two seconds, while the hand is near and
// the camera still

const picture = { grey: scene(), width: GREY };
const moved = { grey: scene(3), width: GREY };
const bottle = { bbox: [300, 200, 40, 80] };
const over = { x: 320, y: 240 };

let hold = createHold();

assert.equal(hold.update(null, over, picture, 0), null);
assert.equal(hold.update(bottle, over, picture, 1000), bottle);
assert.equal(hold.update(null, over, picture, 2900), bottle);
assert.equal(hold.update(null, over, picture, 3001), null);
assert.equal(hold.update(null, over, picture, 3002), null, "never an older place");

hold = createHold();
hold.update(bottle, over, picture, 0);
assert.equal(hold.update(null, over, moved, 100), null, "camera moved");
assert.equal(hold.update(null, over, picture, 200), null, "and stays forgotten");

hold = createHold();
hold.update(bottle, over, picture, 0);
assert.equal(hold.update(null, { x: 100, y: 100 }, picture, 100), null, "hand far away");

hold = createHold();
hold.update(bottle, null, picture, 0);
assert.equal(hold.update(null, null, picture, 100), null, "no hand");


// Speech at least 2.5 seconds apart, and each thing once

const hand = {};
const talker = createTalker("bottle");
const right = { state: "moving", text: "Right.", hand };

assert.equal(talker.next(right, 0), "Right.");
assert.equal(talker.next(right, 2600), null);
assert.equal(talker.next({ ...right, text: "Left." }, 2000), null);
assert.equal(talker.next({ ...right, text: "Left." }, 2600), "Left.");
assert.equal(talker.next({ ...right, text: "Left." }, 8700), "Left.");
assert.equal(
    talker.next({ state: "over", hand }, 12000),
    "Your hand is over the bottle. Reach slowly."
);
assert.equal(talker.next({ state: "over", hand }, 30000), null);
assert.equal(
    talker.next({ state: "lost", hand }, 33000),
    "Lost sight of the bottle. Move your hand away for a moment."
);
assert.equal(talker.next({ state: "lost", hand }, 60000), null);
assert.equal(talker.next(right, 61000, false), null, "not over other speech");
assert.equal(talker.next(right, 61100), "Right.");

const missing = createTalker("bottle");

assert.equal(missing.next({ state: "nohand" }, 0), null);
assert.equal(missing.next({ state: "nohand" }, 3100), "I can't see your hand.");
assert.equal(missing.next({ state: "nohand" }, 30000), null);
missing.next(right, 31000);
assert.equal(missing.next({ state: "nohand" }, 33000), null);
assert.equal(missing.next({ state: "nohand" }, 34500), "I can't see your hand.");


// Never to dangerous things

["knife", "scissors", "oven", "stove", "toaster", "microwave", "kettle", "power outlet"]
    .forEach(label => assert.match(refuse({ name: label, labels: [label] }), /won't guide your hand/, label));

assert.equal(
    refuse({ name: "knife", labels: ["knife"] }),
    "I can find the knife, but I won't guide your hand to it."
);
assert.match(refuse({ name: "scissors", labels: ["scissors"] }), /to them\.$/);
assert.match(refuse({ name: "person", labels: ["person"] }), /only guide your hand to things/);
assert.equal(refuse({ name: "cup", labels: ["cup"] }), null);


// Never claims to feel a touch

const words = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../static/hand.js"), "utf8"
).match(/"[^"\n]*"|`[^`]*`/g).join(" ");

assert.doesNotMatch(words, /got it|touching|you have it|safe to/i);
