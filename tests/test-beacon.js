const assert = require("node:assert/strict");

const load = require("./load");

const { mapping } = load("beacon.js").VisionBeacon;

const near = (actual, expected, margin = 1e-9) =>
    assert.ok(Math.abs(actual - expected) <= margin, `${actual} ${expected}`);


// Left and right

near(mapping.pan(-1), -1);
near(mapping.pan(0), 0);
near(mapping.pan(0.4), 0.4);
near(mapping.pan(3), 1);


// Height: one octave, rising all the way, in equal musical steps

near(mapping.pitch(-1), 440);
near(mapping.pitch(1), 880);
near(mapping.pitch(5), 880);
near(mapping.pitch(0) / mapping.pitch(-1), mapping.pitch(1) / mapping.pitch(0));


// Closeness: the same at every edge, faster towards the centre

near(mapping.distance(1, 0), 1);
near(mapping.distance(0, -1), 1);
near(mapping.distance(-0.2, 0.6), 0.6);
near(mapping.rate(1), 1.5);
near(mapping.rate(0), 7);

for (let i = 0; i < 100; i++) {
    assert.ok(mapping.rate(i / 100) > mapping.rate((i + 1) / 100));
    assert.ok(mapping.pitch(i / 50 - 1) < mapping.pitch((i + 1) / 50 - 1));
}


// Centred: separate limits for entering and leaving

assert.equal(mapping.isCentred(0.15, false), true);
assert.equal(mapping.isCentred(0.2, false), false);
assert.equal(mapping.isCentred(0.2, true), true);
assert.equal(mapping.isCentred(0.26, true), false);

let centred = true;

for (let i = 0; i < 100; i++) {
    centred = mapping.isCentred(i % 2 ? 0.16 : 0.24, centred);
    assert.equal(centred, true);
}


// Smoothing gets there without overshooting, whatever the step size

let one = 0;

for (let i = 0; i < 40; i++) {
    const next = mapping.smooth(one, 1, 0.025);
    assert.ok(next > one && next < 1);
    one = next;
}

near(one, mapping.smooth(0, 1, 1), 1e-9);
assert.ok(one > 0.99);
near(mapping.smooth(0.3, 0.8, 0), 0.3);


// Volume

near(mapping.gain(0), 0);
assert.ok(mapping.gain(1) <= 0.6);
assert.ok(mapping.gain(0.5) < 0.2);
