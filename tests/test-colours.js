const assert = require("node:assert/strict");

const load = require("./load");

const { VisionColours } = load("colours.js");

const {
    toLab, difference, nameColour, getSquares, analysePair, compareItems,
    settleResults, describeResult, describeColour
} = VisionColours;


// Published CIEDE2000 examples (Sharma, Wu and Dalal, 2005)

[
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0000],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[22.7233, 20.0904, -46.6940], [23.0331, 14.9730, -42.5619], 2.0373],
    [[2.0776, 0.0795, -1.1350], [0.9033, -0.0636, -0.5514], 0.9082]
].forEach(([one, two, expected]) => {
    assert.ok(Math.abs(difference(one, two) - expected) < 0.0002, `${expected}`);
    assert.ok(Math.abs(difference(two, one) - expected) < 0.0002, `${expected} turned round`);
});


// Names

[
    ["black", 20, 20, 22], ["white", 245, 245, 242], ["grey", 128, 128, 128],
    ["dark grey", 70, 70, 72], ["light grey", 200, 200, 200],
    ["red", 200, 30, 40], ["dark red", 100, 10, 15], ["orange", 250, 140, 20],
    ["yellow", 250, 220, 40], ["green", 40, 150, 60], ["dark green", 15, 70, 30],
    ["blue", 40, 90, 200], ["dark blue", 20, 28, 75], ["light blue", 150, 200, 240],
    ["purple", 120, 40, 140], ["pink", 245, 130, 170], ["light pink", 255, 200, 210],
    ["brown", 120, 75, 40], ["dark brown", 60, 35, 20], ["light brown", 200, 165, 120],
    ["cream", 245, 235, 205]
].forEach(([name, ...rgb]) => assert.equal(nameColour(toLab(...rgb)).name, name, rgb.join()));


// ======================================
// TWO ITEMS IN ONE PICTURE
// ======================================

const WIDTH = 200;
const HEIGHT = 150;

let seed = 1;

const noise = amount => {
    seed = seed * 16807 % 2147483647;
    return (seed / 2147483647 - 0.5) * 2 * amount;
};

const PLAIN = colour => () => colour;

const STRIPED = (one, two, width, along = "y") => (x, y) =>
    Math.floor((along === "y" ? y : x) / width) % 2 ? two : one;

const DOTTED = (one, two, every) => (x, y) =>
    Math.hypot(x % every - every / 2, y % every - every / 2) < every * 0.3
        ? two : one;

// "light" multiplies everything. "slope" makes the right side brighter, as a
// window would.

const WALL = PLAIN([105, 175, 120]);

function draw(left, right, { light = 1, slope = 0, grain = 5, wall = WALL, hand, scale = 0.9 } = {}) {

    const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);

    const squares = getSquares(WIDTH, HEIGHT);

    for (let y = 0; y < HEIGHT; y++) {

        for (let x = 0; x < WIDTH; x++) {

            const side = squares.findIndex(({ x: left, y: top, size }) => {
                const edge = size * (1 - scale) / 2;
                return x >= left + edge && x < left + size - edge &&
                    y >= top + edge && y < top + size - edge;
            });

            const item = [left, right][side];

            let colour = item
                ? item(x - squares[side].x, y - squares[side].y)
                : wall(x, y);

            // A hand at the top of the item.

            if (item && hand && y - squares[side].y < squares[side].size * hand) {
                colour = [205, 150, 120];
            }

            const shine = light * (1 + slope * (x / WIDTH - 0.5)) * (1 + noise(0.04));

            const at = (y * WIDTH + x) * 4;

            [0, 1, 2].forEach(part => {
                pixels[at + part] = (colour?.[part] ?? 0) * shine + noise(grain);
            });

        }

    }

    return pixels;

}

const brightness = pixels =>
    pixels.reduce((sum, value) => sum + value, 0) / (WIDTH * HEIGHT * 3);

function match(left, right, options = {}) {

    const pixels = draw(left, right, options);

    const pair = analysePair(pixels, WIDTH, HEIGHT, options.mirrored);

    if (pair.problem) {
        return pair.problem;
    }

    return describeResult(
        compareItems(pair.left, pair.right, brightness(pixels)),
        pair.left, pair.right
    );

}

const NAVY = [30, 38, 85];
const BLACK = [32, 32, 34];
const GREY = [125, 125, 128];
const WHITE = [235, 235, 232];
const BLUE = [40, 80, 190];
const RED = [190, 35, 45];


// The same item, under different light, uneven light and a noisy camera

[[BLUE, "blue"], [RED, "red"], [GREY, "grey"], [WHITE, "white"]].forEach(([colour, name]) =>
    [{}, { light: 0.7 }, { light: 1.05 }, { slope: 0.25 }, { grain: 12 }].forEach(options =>
        assert.match(
            match(PLAIN(colour), PLAIN(colour), options),
            /^These look like a pair\. Both are .+ and plain\.$/,
            `${name} ${JSON.stringify(options)}`
        )
    )
);

assert.equal(
    match(PLAIN(NAVY), PLAIN(NAVY)),
    "These look like a pair. Both are dark blue and plain."
);


// Black and navy: different in good light, never a pair, not sure in the dark

assert.equal(
    match(PLAIN(BLACK), PLAIN(NAVY)),
    "Not a match. The left one is black and the right one is dark blue."
);

[0.5, 0.4, 0.3].forEach(light =>
    [[BLACK, NAVY], [BLACK, BLACK], [NAVY, NAVY], [BLACK, [62, 40, 28]]].forEach(([one, two]) =>
        assert.equal(
            match(PLAIN(one), PLAIN(two), { light }),
            "I'm not sure. Both are very dark. Try again in brighter light.",
            `${light} ${one} ${two}`
        )
    )
);


// The left one is the one in the user's left hand

assert.equal(
    match(PLAIN(BLACK), PLAIN(NAVY), { mirrored: true }),
    "Not a match. The left one is dark blue and the right one is black."
);


// Plain and striped

const STRIPES = STRIPED(GREY, WHITE, 8);

assert.equal(
    match(PLAIN(GREY), STRIPES),
    "Not a match. Both are grey, but the right one has stripes."
);

assert.equal(
    match(PLAIN(GREY), STRIPES, { mirrored: true }),
    "Not a match. Both are grey, but the left one has stripes."
);

assert.match(match(STRIPES, STRIPES), /^These look like a pair\. Both are .*stripes\.$/);

assert.match(match(STRIPED(BLUE, WHITE, 5), STRIPED(BLUE, WHITE, 14)), /^Not a match\..*wider stripes/);
assert.match(match(STRIPED(BLUE, WHITE, 8), STRIPED(BLUE, WHITE, 8, "x")), /^I'm not sure\..*directions/);
assert.match(match(STRIPED(BLUE, WHITE, 8), STRIPED(RED, WHITE, 8)), /^Not a match/);


// Spots, and spots against stripes, are never a pair with each other

assert.match(match(DOTTED(WHITE, BLUE, 20), DOTTED(WHITE, BLUE, 20)), /^These look like a pair.*blue pattern/);
assert.doesNotMatch(match(DOTTED(WHITE, BLUE, 24), DOTTED(WHITE, BLUE, 9)), /pair/);
assert.doesNotMatch(match(DOTTED(WHITE, BLUE, 20), STRIPED(WHITE, BLUE, 8)), /pair/);
assert.match(match(PLAIN(WHITE), DOTTED(WHITE, BLUE, 20)), /^Not a match.*right one has a pattern/);


// Near colours are never called a pair

[
    [BLUE, [70, 105, 205]], [RED, [165, 40, 90]], [GREY, [150, 140, 125]],
    [WHITE, [235, 222, 190]], [[120, 75, 40], [120, 95, 45]]
].forEach(([one, two]) =>
    assert.doesNotMatch(match(PLAIN(one), PLAIN(two)), /pair/, `${one} ${two}`)
);


// Many colours and no main one

const PATCHES = (x, y) => [
    BLUE, RED, WHITE, [250, 220, 40], GREY
][(Math.floor(x / 12) + 2 * Math.floor(y / 12)) % 5];

assert.doesNotMatch(match(PATCHES, PLAIN(BLUE)), /pair/);
assert.doesNotMatch(match(PATCHES, PATCHES), /^Not a match/);


// Hands

assert.match(match(PLAIN(BLUE), PLAIN(BLUE), { hand: 0.2 }), /pair\. Both are blue and plain/);
assert.match(match(PLAIN(BLUE), PLAIN(BLUE), { hand: 0.4 }), /^I'm not sure\. A hand/);

// A band of skin colour on one of them may belong to it

assert.doesNotMatch(
    match(PLAIN(BLUE), (x, y) => y > 55 ? [205, 150, 120] : BLUE), /pair/
);


// What the user has to change

assert.match(match(PLAIN(BLUE), null), /^I can only see one item\. .*right hand/);
assert.match(match(PLAIN(BLUE), null, { mirrored: true }), /^I can only see one item\. .*left hand/);
assert.match(match(null, null), /^I can't see the items/);
assert.match(match(PLAIN(BLUE), PLAIN(BLUE), { scale: 0.5 }), /closer to the camera/);
assert.doesNotMatch(match(PLAIN([105, 175, 120]), PLAIN(BLUE)), /pair|match/);


// Several pictures must agree. For "match", all of them.

const one = result => ({ result });

assert.equal(settleResults([1, 2, 3, 4, 5].map(() => one("match"))).result, "match");
assert.equal(settleResults([...[1, 2, 3, 4].map(() => one("match")), one("unsure")]).result, "unsure");
assert.equal(settleResults([...[1, 2, 3, 4].map(() => one("different")), one("unsure")]).result, "different");
assert.equal(settleResults([one("match"), one("different"), one("unsure")]).reason, "unsteady");


// One item in the middle

const swatch = item => {
    const pixels = new Uint8ClampedArray(80 * 80 * 4);
    for (let i = 0; i < 6400; i++) {
        item(i % 80, Math.floor(i / 80)).forEach((value, part) => {
            pixels[i * 4 + part] = value + noise(6);
        });
    }
    return pixels;
};

assert.equal(describeColour(swatch(PLAIN(RED)), 80), "Red.");
assert.equal(
    describeColour(swatch((x, y) => y % 16 < 5 ? BLUE : WHITE), 80),
    "Mostly white, with blue stripes."
);
assert.equal(
    describeColour(swatch(PLAIN(NAVY)), 80, 40),
    "Dark blue. The light is dim, so the colour may be wrong."
);
