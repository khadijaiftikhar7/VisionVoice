const assert = require("node:assert/strict");

const load = require("./load");

const { VisionAim } = load("aim.js");

const WIDTH = 480;
const HEIGHT = 270;

// A grey picture with striped "writing" in a box.

function picture(left, top, width, height) {

    const grey = new Uint8Array(WIDTH * HEIGHT).fill(200);

    for (let y = top; y < top + height; y++) {
        for (let x = left; x < left + width; x++) {
            grey[y * WIDTH + x] = x % 4 < 2 ? 20 : 200;
        }
    }

    return grey;

}

const judge = (...box) => VisionAim.judge(picture(...box), WIDTH);

assert.equal(judge(0, 0, 0, 0).state, "none");
assert.equal(judge(120, 60, 240, 120).state, "good");
assert.equal(judge(220, 120, 48, 36).state, "far");
assert.equal([...judge(0, 60, 200, 100).sides].join(), "left");
assert.equal([...judge(0, 60, 480, 100).sides].join(), "left,right");

// One long edge, such as a table, is not writing.
const table = new Uint8Array(WIDTH * HEIGHT).map(
    (_, i) => i % WIDTH < 240 ? 40 : 220
);
assert.equal(VisionAim.judge(table, WIDTH).state, "none");

// Camera away: the camera moves. Camera at the user: the thing moves.
const cut = { state: "cut", sides: ["left"] };
assert.equal(VisionAim.advise(cut, "environment"), "Move your phone left.");
assert.equal(VisionAim.advise(cut, "user"), "Move it left.");
