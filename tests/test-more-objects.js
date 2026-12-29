const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const load = require("./load");

const { VisionMoreObjects } = load("objects.js", "more-objects.js");

const { id2label } = JSON.parse(fs.readFileSync(path.join(
    __dirname, "../static/models/dfine_s_obj365/config.json"
), "utf8"));

const TOTAL = Object.keys(id2label).length;

const indexOf = name =>
    Number(Object.entries(id2label).find(([, value]) => value === name)[0]);


// Raw output with one box for each [{ name: score }, centre and size].

function decode(...items) {

    const logits = new Float32Array(items.length * TOTAL).fill(-10);

    items.forEach(([scores], row) =>
        Object.entries(scores).forEach(([name, score]) => {
            logits[row * TOTAL + indexOf(name)] = Math.log(score / (1 - score));
        })
    );

    const boxes = Float32Array.from(items.flatMap(([, box]) => box));

    return [...VisionMoreObjects.decode({ logits, boxes }, id2label, 640, 480)];

}

const MIDDLE = [0.5, 0.5, 0.25, 0.5];


// The model counts from "None", so its numbers are one higher than in most
// lists. Key must stay a key.

assert.equal(id2label[0], "None");
assert.equal(indexOf("Key"), 252);
assert.equal(indexOf("Glasses"), 8);


// The first detector's format: a label, a score, and a box in pixels.

const [keys] = decode([{ Key: 0.7 }, MIDDLE]);

assert.equal(keys.class, "keys");
assert.ok(Math.abs(keys.score - 0.7) < 1e-6);
assert.deepEqual([...keys.bbox], [240, 120, 160, 240]);

assert.equal(decode([{ Glasses: 0.9 }, MIDDLE])[0].class, "glasses");
assert.equal(decode([{ "Wine Glass": 0.9 }, MIDDLE])[0].class, "wine glass");
assert.equal(decode([{ Boots: 0.9 }, MIDDLE])[0].class, "shoes");
assert.equal(decode([{ "Cell Phone": 0.9 }, MIDDLE])[0].class, "cell phone");


// Unsure, or not something the app offers.

assert.equal(decode([{ Key: 0.3 }, MIDDLE]).length, 0);
assert.equal(decode([{ Car: 0.99, Gun: 0.99 }, MIDDLE]).length, 0);


// The same shoe under two names is one object. Two shoes are two.

assert.equal(decode(
    [{ Sneakers: 0.8 }, MIDDLE], [{ "Other Shoes": 0.6 }, [0.51, 0.5, 0.25, 0.5]]
).length, 1);
assert.equal(decode(
    [{ Sneakers: 0.8 }, MIDDLE], [{ Sneakers: 0.6 }, [0.8, 0.5, 0.25, 0.5]]
).length, 2);


// A box never leaves the picture.

assert.deepEqual(
    [...decode([{ Key: 0.9 }, [0, 1, 0.5, 0.5]])[0].bbox], [0, 360, 160, 120]
);
