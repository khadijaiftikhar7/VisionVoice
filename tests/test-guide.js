const assert = require("node:assert/strict");

const load = require("./load");

const { VisionGuide } = load("guide.js");

const at = (offsetX, offsetY = 0) => ({ offsetX, offsetY });

const order = (x, y, facing) =>
    VisionGuide.direction(at(x, y), facing).words;


// A phone is turned. A laptop's camera looks at the user, so they are told
// which side of them it is.

assert.equal(order(-0.9, 0, "environment"), "Go left.");
assert.equal(order(0.5, 0, "environment"), "A little right.");
assert.equal(order(0, 0.8, "environment"), "Tilt your phone up.");
assert.equal(order(0, 0, "environment"), "Straight ahead. Reach forward.");
assert.equal(order(-0.9, 0, "user"), "It's on your left.");
assert.equal(order(0.5, 0, "user"), "A little to your right.");
assert.equal(order(0, -0.8, "user"), "It's lower down.");
assert.equal(order(0.1, 0.1, "user"), "It's right in front of you.");

// Lost: back the way it went. Never seen: how to search.

assert.equal(
    VisionGuide.searching(at(-0.7, 0.1), "environment"), "Go back left."
);
assert.equal(
    VisionGuide.searching(null, "environment"),
    "I don't see it yet. Turn slowly to your right."
);


// Orders are said again, but not on top of each other.

let time = 0;

const said = [];

const guide = VisionGuide.createGuide("phone", {
    say: words => said.push(words),
    now: () => time
});

const heard = () => said.splice(0);

guide.seen(at(-0.9), "environment");
assert.deepEqual(heard(), ["I see your phone. Go left."]);

time = 1000;
guide.seen(at(-0.9), "environment");
assert.deepEqual(heard(), [], "too soon");

time = 1500;
guide.seen(at(0), "environment");
assert.deepEqual(heard(), ["Straight ahead. Reach forward."], "changed");

time = 5200;
guide.seen(at(0), "environment");
assert.deepEqual(heard(), ["Straight ahead. Reach forward."], "again");

time = 6000;
guide.missing("environment");
assert.deepEqual(heard(), [], "only just gone");

time = 12000;
guide.seen(at(0.9), "environment", true);
assert.deepEqual(heard(), [], "something else is being said");

guide.missing("environment");
assert.deepEqual(heard(), ["Go back right."]);

time = 19000;
guide.missing("environment");
assert.deepEqual(heard(), ["I don't see it yet. Turn slowly to your right."]);

assert.equal(
    VisionGuide.searching(at(0.1, -0.2), "user"),
    "I lost sight of it. Hold still."
);
