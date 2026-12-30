
/* ==========================================
   VISIONVOICE — COLOURS AND PATTERNS

   Works out what colour something is, and whether two
   things in the same picture look alike. Nothing here
   touches the page. Tested in tests/test-colours.js.

   Saying "match" about two different things is the worst
   mistake, so anything doubtful is "not sure".
========================================== */

(() => {

    // Estimates. They have not been tuned on real pictures yet. The page
    // /match-trial shows the results for your own pictures.

    const LIMITS = {

        // Colour differences (CIEDE2000). Up to "same" is the same colour
        // and from "different" on is another one. Between them: not sure.
        same: 4.5,
        different: 10,

        // Black, navy and dark brown look alike in poor light. A strong
        // colour does not.
        dark: 28,
        darkStrength: 38,
        sameDark: 3.5,
        darkLight: 90,
        crushed: 4,

        // Under this average brightness a colour may be wrong.
        dimLight: 70,

        // How far a pixel must be from the colours behind an item to belong
        // to the item.
        background: 13,

        // The part of its square an item must fill.
        missing: 0.08,
        small: 0.18,

        // The part of what differs from the background that must hang
        // together. Less means the background is showing as the item.
        whole: 0.7,

        // Colours covering less of an item than this are ignored.
        patch: 0.08,

        // Two shades of the same cloth are one colour.
        shade: 9,

        // The part of the pattern that must lie in straight lines.
        stripes: 0.55,

        // How different the width of two stripes may be.
        spacing: 1.4,
        otherSpacing: 2

    };


    // ======================================
    // COLOUR NUMBERS
    // ======================================

    const linear = Float32Array.from({ length: 256 }, (_, value) => {

        const part = value / 255;

        return part <= 0.04045
            ? part / 12.92
            : ((part + 0.055) / 1.055) ** 2.4;

    });


    // From red, green and blue to CIELAB, where distances are close to what
    // people see.

    function toLab(red, green, blue) {

        const r = linear[red];
        const g = linear[green];
        const b = linear[blue];

        const curve = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;

        const x = curve((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
        const y = curve(0.2126 * r + 0.7152 * g + 0.0722 * b);
        const z = curve((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);

        return [116 * y - 16, 500 * (x - y), 200 * (y - z)];

    }


    const RADIANS = Math.PI / 180;

    const getHue = (a, b) =>
        (Math.atan2(b, a) / RADIANS + 360) % 360;


    // CIEDE2000. "light" is how much lightness counts: 1 is the standard
    // and 2 is usual for cloth, which has folds and shadows.

    function difference([l1, a1, b1], [l2, a2, b2], light = 1) {

        const average = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;

        const g = 0.5 * (1 - Math.sqrt(
            average ** 7 / (average ** 7 + 25 ** 7)
        ));

        const x1 = a1 * (1 + g);
        const x2 = a2 * (1 + g);

        const c1 = Math.hypot(x1, b1);
        const c2 = Math.hypot(x2, b2);

        const h1 = c1 ? getHue(x1, b1) : 0;
        const h2 = c2 ? getHue(x2, b2) : 0;

        const grey = c1 * c2 === 0;

        let turn = grey ? 0 : h2 - h1;

        if (turn > 180) {
            turn -= 360;
        } else if (turn < -180) {
            turn += 360;
        }

        const dL = l2 - l1;
        const dC = c2 - c1;
        const dH = 2 * Math.sqrt(c1 * c2) * Math.sin(turn / 2 * RADIANS);

        const l = (l1 + l2) / 2;
        const c = (c1 + c2) / 2;

        const h = grey ? h1 + h2
            : Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2
            : (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;

        const t = 1 -
            0.17 * Math.cos((h - 30) * RADIANS) +
            0.24 * Math.cos(2 * h * RADIANS) +
            0.32 * Math.cos((3 * h + 6) * RADIANS) -
            0.20 * Math.cos((4 * h - 63) * RADIANS);

        const sL = 1 + 0.015 * (l - 50) ** 2 / Math.sqrt(20 + (l - 50) ** 2);
        const sC = 1 + 0.045 * c;
        const sH = 1 + 0.015 * c * t;

        const rotation =
            -2 * Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7)) *
            Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * RADIANS);

        const partC = dC / sC;
        const partH = dH / sH;

        return Math.sqrt(
            (dL / (light * sL)) ** 2 + partC ** 2 + partH ** 2 +
            rotation * partC * partH
        );

    }


    // Between two items, when the light may be a little brighter on one side.
    const itemDifference = (one, two) => difference(one, two, 1.3);

    // Between two parts of the same item, which has folds and shadows.
    const clothDifference = (one, two) => difference(one, two, 2);


    // ======================================
    // COLOUR NAMES
    // ======================================

    // { base, name }, such as { base: "blue", name: "dark blue" }.

    function nameColour([l, a, b]) {

        const strength = Math.hypot(a, b);

        const hue = getHue(a, b);

        const plain = base => ({ base, name: base });

        const shaded = (base, dark, light) => ({
            base,
            name: l < dark ? `dark ${base}` : l > light ? `light ${base}` : base
        });

        // A dark colour needs less strength to be more than black.

        if (strength < (l < 30 ? 6 : l > 80 ? 5 : 8)) {

            return l < 20 ? plain("black")
                : l > 87 ? plain("white")
                : shaded("grey", 42, 70);

        }

        if (l > 78 && strength < 26 && hue > 55 && hue < 115) {
            return plain("cream");
        }

        if (hue < 20 || hue >= 335) {
            return l > 58
                ? shaded("pink", 0, 84)
                : shaded("red", 33, 100);
        }

        if (hue < 48) {

            // A weak, dark red looks brown.

            return l > 66 ? shaded("pink", 0, 84)
                : strength < 32 ? shaded("brown", 30, 60)
                : shaded("red", 33, 100);

        }

        if (hue < 78) {
            return l > 60 && strength > 45
                ? shaded("orange", 0, 101)
                : shaded("brown", 30, 60);
        }

        if (hue < 107) {
            return l > 62 && strength > 30 ? plain("yellow")
                : hue < 92 ? shaded("brown", 30, 60)
                : shaded("green", 38, 75);
        }

        if (hue < 195) {
            return shaded("green", 38, 75);
        }

        if (hue < 309) {
            return shaded("blue", 33, 68);
        }

        return shaded("purple", 30, 68);

    }


    // ======================================
    // GROUPING PIXELS BY COLOUR
    // ======================================

    const distance = (one, two) => Math.hypot(
        one[0] - two[0], one[1] - two[1], one[2] - two[2]
    );


    // Finds up to "count" groups of like colours. It always starts from the
    // same places, so the same picture always gives the same answer.

    const MOST_SAMPLES = 1200;

    function groupColours(all, count) {

        // Some of the pixels are enough, and much faster.

        const step = Math.ceil(all.length / MOST_SAMPLES);

        const colours = step > 1
            ? all.filter((_, index) => index % step === 0)
            : all;

        const mean = list => [0, 1, 2].map(
            part => list.reduce((sum, lab) => sum + lab[part], 0) / list.length
        );

        const centres = [mean(colours)];

        while (centres.length < count) {

            let furthest = null;
            let most = 0;

            colours.forEach(lab => {

                const near = Math.min(
                    ...centres.map(centre => distance(lab, centre))
                );

                if (near > most) {
                    most = near;
                    furthest = lab;
                }

            });

            // Everything is close to a centre already.

            if (most < 6) {
                break;
            }

            centres.push(furthest);

        }

        const nearest = lab => {

            let best = 0;

            centres.forEach((centre, index) => {
                if (distance(lab, centre) < distance(lab, centres[best])) {
                    best = index;
                }
            });

            return best;

        };

        for (let round = 0; round < 8; round++) {

            const groups = centres.map(() => []);

            colours.forEach(lab => groups[nearest(lab)].push(lab));

            groups.forEach((group, index) => {
                if (group.length) {
                    centres[index] = mean(group);
                }
            });

        }

        const sizes = centres.map(() => 0);
        const spreads = centres.map(() => 0);

        colours.forEach(lab => {

            const index = nearest(lab);

            sizes[index]++;
            spreads[index] += distance(lab, centres[index]) ** 2;

        });

        return centres
            .map((lab, index) => ({
                lab,
                share: sizes[index] / colours.length,
                spread: Math.sqrt(spreads[index] / (sizes[index] || 1))
            }))
            .filter(group => group.share > 0);

    }


    // Joins shades of one colour. The largest come first.

    function mergeShades(groups) {

        const merged = groups
            .map(group => ({ ...group }))
            .sort((a, b) => b.share - a.share);

        for (let i = 0; i < merged.length; i++) {

            for (let j = merged.length - 1; j > i; j--) {

                const one = merged[i];
                const two = merged[j];

                if (clothDifference(one.lab, two.lab) < LIMITS.shade) {

                    const share = one.share + two.share;

                    one.lab = one.lab.map((value, part) =>
                        (value * one.share + two.lab[part] * two.share) / share
                    );

                    one.share = share;

                    merged.splice(j, 1);

                }

            }

        }

        return merged.sort((a, b) => b.share - a.share);

    }


    // ======================================
    // FINDING THE TWO ITEMS
    // ======================================

    // The two squares, as { x, y, size } in a picture of this size. The page
    // draws them in the same places.

    function getSquares(width, height) {

        const size = Math.floor(Math.min(width * 0.4, height * 0.8));

        const y = Math.round((height - size) / 2);

        return [0.27, 0.73].map(middle => ({
            x: Math.round(width * middle - size / 2),
            y,
            size
        }));

    }


    // From pixels to a list of colours, one for each pixel. Each is averaged
    // with its neighbours, which removes most of a camera's noise.

    function readLab(pixels, width) {

        const height = pixels.length / 4 / width;

        const list = new Array(width * height);

        for (let y = 0; y < height; y++) {

            for (let x = 0; x < width; x++) {

                let red = 0;
                let green = 0;
                let blue = 0;
                let count = 0;

                for (let v = Math.max(0, y - 1); v <= y + 1 && v < height; v++) {

                    for (let u = Math.max(0, x - 1); u <= x + 1 && u < width; u++) {

                        const at = (v * width + u) * 4;

                        red += pixels[at];
                        green += pixels[at + 1];
                        blue += pixels[at + 2];
                        count++;

                    }

                }

                list[y * width + x] = toLab(
                    Math.round(red / count),
                    Math.round(green / count),
                    Math.round(blue / count)
                );

            }

        }

        return list;

    }


    // What is behind the items: the strip between the squares, and the edges
    // above and beside them. Not below, where arms and long socks hang.

    function findBackground(lab, width, squares) {

        const [left, right] = squares;

        const samples = [];

        for (let y = 0; y < left.y + left.size; y += 2) {

            for (let x = 0; x < width; x += 2) {

                const outside = y < left.y - 1 ||
                    x < left.x - 1 ||
                    x > right.x + right.size ||
                    (x > left.x + left.size && x < right.x - 1);

                if (outside) {
                    samples.push(lab[y * width + x]);
                }

            }

        }

        return groupColours(samples, 6).filter(group => group.share >= 0.05);

    }


    // Pixels that touch each other, as lists of positions, largest first.

    function findBlobs(mask, size) {

        const seen = new Uint8Array(mask.length);

        const blobs = [];

        for (let start = 0; start < mask.length; start++) {

            if (!mask[start] || seen[start]) {
                continue;
            }

            const blob = [start];

            seen[start] = 1;

            for (let next = 0; next < blob.length; next++) {

                const at = blob[next];
                const x = at % size;

                [
                    x > 0 ? at - 1 : -1,
                    x < size - 1 ? at + 1 : -1,
                    at - size,
                    at + size
                ].forEach(other => {

                    if (mask[other] && !seen[other]) {
                        seen[other] = 1;
                        blob.push(other);
                    }

                });

            }

            blobs.push(blob);

        }

        return blobs.sort((a, b) => b.length - a.length);

    }


    function looksLikeSkin([l, a, b]) {

        const strength = Math.hypot(a, b);

        const hue = getHue(a, b);

        return l > 20 && l < 88 && strength > 9 && strength < 48 &&
            hue > 22 && hue < 80;

    }


    // One item: { state, colours, pattern, hand }. "state" is "ok", "missing",
    // "small" or "blended".

    function measureItem(lab, width, square, background) {

        const { size } = square;

        const inside = Array.from({ length: size * size }, (_, index) =>
            lab[
                (square.y + Math.floor(index / size)) * width +
                square.x + index % size
            ]
        );

        const mask = Uint8Array.from(inside, colour =>
            background.every(group =>
                distance(colour, group.lab) >
                    Math.max(LIMITS.background, group.spread * 2.5)
            ) ? 1 : 0
        );

        const total = mask.reduce((sum, value) => sum + value, 0);

        const [item] = findBlobs(mask, size);

        if (!item || total < mask.length * LIMITS.missing) {
            return { state: "missing" };
        }

        if (item.length < total * LIMITS.whole) {
            return { state: "blended" };
        }

        if (item.length < mask.length * LIMITS.small) {
            return { state: "small" };
        }

        return {
            state: "ok",
            ...describePixels(trimEdge(item, size), inside, size)
        };

    }


    // At its edge an item mixes with what is behind it.

    const TRIM = 3;

    function trimEdge(item, size) {

        const mask = new Uint8Array(size * size);

        item.forEach(at => {
            mask[at] = 1;
        });

        const has = (x, y) =>
            x < 0 || y < 0 || x >= size || y >= size || mask[y * size + x];

        return item.filter(at => {

            const x = at % size;
            const y = Math.floor(at / size);

            return has(x - TRIM, y) && has(x + TRIM, y) &&
                has(x, y - TRIM) && has(x, y + TRIM);

        });

    }


    // The pixels that look like their neighbours. The others lie where two
    // colours meet, and show a mixture that is not really there.

    const FLAT = 8;

    function findFlat(item, inside, size) {

        const flat = item.filter(at => {

            const x = at % size;

            return x > 0 && x < size - 1 &&
                at >= size && at < inside.length - size &&
                distance(inside[at - 1], inside[at + 1]) < FLAT &&
                distance(inside[at - size], inside[at + size]) < FLAT;

        });

        return flat.length > item.length / 6 ? flat : item;

    }


    // The main colours and the pattern of an item. "item" lists the
    // positions of its pixels.

    function describePixels(item, inside, size) {

        const colours = mergeShades(groupColours(
            findFlat(item, inside, size).map(at => inside[at]), 5
        ).filter(group => group.share >= 0.02));

        const nearest = lab => colours.reduce(
            (best, group, index) =>
                distance(lab, group.lab) < distance(lab, colours[best].lab)
                    ? index : best,
            0
        );

        const labels = new Int8Array(size * size).fill(-1);

        colours.forEach(group => {
            group.share = 0;
        });

        item.forEach(at => {
            labels[at] = nearest(inside[at]);
            colours[labels[at]].share += 1 / item.length;
        });

        // A hand is one patch of skin colour. Skin-coloured stripes are many.

        const hand = colours.findIndex((group, index) => {

            if (group.share > 0.6 || !looksLikeSkin(group.lab)) {
                return false;
            }

            const own = Uint8Array.from(labels, label => label === index ? 1 : 0);

            const [largest] = findBlobs(own, size);

            return largest?.length >= group.share * item.length * 0.75;

        });

        const kept = colours.filter((group, index) =>
            index !== hand && group.share >= LIMITS.patch
        );

        const whole = kept.reduce((sum, group) => sum + group.share, 0);

        const main = kept
            .map(({ lab, share }) => ({ lab, share: share / whole }))
            .sort((a, b) => b.share - a.share)
            .slice(0, 3);

        // Counted from the largest colour, whichever number it has.

        const base = colours.findIndex(group => group.lab === main[0].lab);

        return {
            colours: main,
            hand: hand >= 0 ? colours[hand].share : 0,
            pattern: main.length > 1
                ? findPattern(labels, size, hand, base)
                : { kind: "plain" }
        };

    }


    // ======================================
    // PATTERNS
    // ======================================

    const DIRECTIONS = 12;


    // Looks along lines in twelve directions. Stripes have the same colour
    // all along a line, and change from one line to the next.

    function findPattern(labels, size, hand, base) {

        const points = [];

        labels.forEach((label, at) => {

            if (label >= 0 && label !== hand) {
                points.push([
                    at % size, Math.floor(at / size), label === base ? 0 : 1
                ]);
            }

        });

        const share = points.reduce((sum, point) => sum + point[2], 0) /
            points.length;

        const variance = share * (1 - share);

        if (!variance) {
            return { kind: "plain" };
        }

        const lines = Array.from({ length: DIRECTIONS }, (_, index) => {

            const angle = index * Math.PI / DIRECTIONS;

            const along = Math.cos(angle);
            const across = Math.sin(angle);

            const sums = new Map();

            points.forEach(([x, y, other]) => {

                const line = Math.round((x * along + y * across) / 1.5);

                const sum = sums.get(line) ?? { count: 0, other: 0 };

                sum.count++;
                sum.other += other;

                sums.set(line, sum);

            });

            let explained = 0;
            let changes = 0;
            let current = null;

            [...sums.keys()].sort((a, b) => a - b).forEach(line => {

                const { count, other } = sums.get(line);

                const part = other / count;

                explained += count * (part - share) ** 2;

                // A line must be clearly one or the other to count.

                const side = part > 0.65 ? 1 : part < 0.35 ? 0 : null;

                if (count > size / 8 && side !== null && side !== current) {
                    changes += current === null ? 0 : 1;
                    current = side;
                }

            });

            return {
                angle: index * 180 / DIRECTIONS,
                strength: explained / points.length / variance,
                changes,
                width: sums.size * 1.5 / Math.max(1, changes)
            };

        });

        const best = lines.reduce((a, b) => b.strength > a.strength ? b : a);

        if (best.strength >= LIMITS.stripes && best.changes >= 3) {

            return {
                kind: "striped",
                angle: best.angle,
                spacing: best.width / size
            };

        }

        // How fine the pattern is: how often neighbours differ.

        let edges = 0;
        let pairs = 0;

        labels.forEach((label, at) => {

            const next = labels[at + 1];

            if (label >= 0 && next >= 0 && (at + 1) % size) {
                pairs++;
                edges += (label === base) !== (next === base) ? 1 : 0;
            }

        });

        return { kind: "patterned", grain: edges / pairs };

    }


    // ======================================
    // COMPARING
    // ======================================

    // How far apart two sets of colours are. Every part of one item is
    // paired with the nearest colour left in the other. The worst pair that
    // covers at least "enough" of the item counts.

    function compareColours(one, two, enough) {

        const left = one.map(({ lab, share }) => ({ lab, share }));
        const right = two.map(({ lab, share }) => ({ lab, share }));

        const pairs = left.flatMap(a => right.map(b => ({
            a, b, gap: itemDifference(a.lab, b.lab)
        }))).sort((x, y) => x.gap - y.gap);

        let worst = 0;

        pairs.forEach(({ a, b, gap }) => {

            const shared = Math.min(a.share, b.share);

            a.share -= shared;
            b.share -= shared;

            if (shared >= enough) {
                worst = Math.max(worst, gap);
            }

        });

        return worst;

    }


    // The two main colours, one of each item, that are most alike.

    function findShared(one, two) {

        // The largest one always counts, even in something very colourful.

        const main = item => item.colours.filter(
            ({ share }, index) => !index || share >= 0.3
        );

        return main(one)
            .flatMap(a => main(two).map(b => ({
                lab: a.lab,
                gap: itemDifference(a.lab, b.lab)
            })))
            .reduce((best, pair) => pair.gap < best.gap ? pair : best);

    }


    // { result, reason, gap, shared }. "result" is "match", "different" or
    // "unsure", and "shared" is a colour that both items have. "light" is
    // the average brightness of the picture, from 0 to 255.

    function compareItems(one, two, light = 128) {

        const [first, second] = [one, two].map(item => item.colours[0].lab);

        const { lab: shared, gap } = findShared(one, two);

        const answer = (result, reason, value = gap) =>
            ({ result, reason, gap: value, shared });

        // One hand covers a large part of its item, or what looks like a
        // hand is a part of only one of them.

        if (Math.abs(one.hand - two.hand) > 0.15 || one.hand + two.hand > 0.5) {
            return answer("unsure", "hand");
        }

        const dark = [first, second].every(([l, a, b]) =>
            l < LIMITS.dark && Math.hypot(a, b) < LIMITS.darkStrength
        );

        if (dark && (
            light < LIMITS.darkLight ||
            Math.min(first[0], second[0]) < LIMITS.crushed
        )) {
            return answer("unsure", "dark");
        }

        if (gap >= LIMITS.different) {
            return answer("different", "colour");
        }

        const kinds = [one, two].map(item => item.pattern.kind);

        if (kinds[0] !== kinds[1]) {

            // A plain item has no second colour. A weak one may be a shadow.

            const patterned = kinds[0] === "plain" ? two : one;

            const sure = kinds.includes("plain") &&
                patterned.colours[1].share >= 0.15;

            return answer(sure ? "different" : "unsure", "pattern");

        }

        const all = compareColours(one.colours, two.colours, 0.12);

        // A small part may only be a print that is held a little higher.

        const most = compareColours(one.colours, two.colours, 0.25);

        if (most >= LIMITS.different) {
            return answer("different", "colours", most);
        }

        if (kinds[0] === "striped") {

            const turn = Math.abs(one.pattern.angle - two.pattern.angle);

            if (Math.min(turn, 180 - turn) > 30) {
                return answer("unsure", "direction", all);
            }

            const wider = Math.max(one.pattern.spacing, two.pattern.spacing) /
                Math.min(one.pattern.spacing, two.pattern.spacing);

            if (wider > LIMITS.spacing) {
                return answer(
                    wider > LIMITS.otherSpacing ? "different" : "unsure",
                    "spacing",
                    all
                );
            }

        }

        if (kinds[0] === "patterned") {

            const finer = Math.max(one.pattern.grain, two.pattern.grain) /
                Math.max(0.001, Math.min(one.pattern.grain, two.pattern.grain));

            if (finer > LIMITS.spacing) {
                return answer("unsure", "detail", all);
            }

        }

        if (all > (dark ? LIMITS.sameDark : LIMITS.same)) {
            return answer("unsure", dark ? "dark" : "close", all);
        }

        return answer("match", null, all);

    }


    // ======================================
    // WORDS
    // ======================================

    function joinWords(words) {

        return words.length > 1
            ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
            : words[0];

    }


    // "dark blue and plain", or "mostly white, with blue stripes".

    function describeItem({ colours, pattern }) {

        const [main, ...others] = [
            ...new Set(colours.map(({ lab }) => nameColour(lab).name))
        ];

        if (pattern.kind === "plain") {
            return `${main} and plain`;
        }

        const kind = pattern.kind === "striped" ? "stripes" : "a pattern";

        if (!others.length) {
            return `${main}, with ${kind}`;
        }

        const colour = joinWords(others);

        const added = pattern.kind === "striped"
            ? `${colour} stripes`
            : `a ${colour} pattern`;

        return `${colours[0].share >= 0.6 ? "mostly " : ""}${main}, with ${added}`;

    }


    // "left" and "right" are the items in the user's own hands.

    function describeResult({ result, reason, shared }, left, right) {

        const names = [left, right].map(
            item => nameColour(item.colours[0].lab).name
        );

        const same = names[0] === names[1];

        const both = reason === "colour" || reason === "close"
            ? same ? `Both are ${names[0]}` : "The colours are close"
            : shared ? `Both are ${nameColour(shared).name}` : "";

        if (result === "match") {
            return `These look like a pair. Both are ${describeItem(left)}.`;
        }

        if (result === "different") {

            if (reason === "pattern") {

                const plain = left.pattern.kind === "plain";

                const word = (plain ? right : left).pattern.kind === "striped"
                    ? "stripes" : "a pattern";

                return `Not a match. ${both}, but the ` +
                    `${plain ? "right" : "left"} one has ${word}.`;

            }

            if (reason === "spacing") {

                const wider = left.pattern.spacing > right.pattern.spacing
                    ? "left" : "right";

                return `Not a match. ${both}, but the ${wider} one has wider stripes.`;

            }

            if (!same && reason === "colour") {
                return `Not a match. The left one is ${names[0]} and ` +
                    `the right one is ${names[1]}.`;
            }

            if (reason === "colours") {
                return `Not a match. The left one is ${describeItem(left)}. ` +
                    `The right one is ${describeItem(right)}.`;
            }

            const lightness = left.colours[0].lab[0] - right.colours[0].lab[0];

            return Math.abs(lightness) > 12
                ? `Not a match. ${both}, but the ` +
                    `${lightness > 0 ? "left" : "right"} one is lighter.`
                : `Not a match. ${both}, but not the same ${
                    nameColour(left.colours[0].lab).base}.`;

        }

        return `I'm not sure. ${{
            hand: "A hand covers too much. Hold them by the edge.",
            dark: "Both are very dark. Try again in brighter light.",
            pattern: "The patterns are hard to see. Hold them flat and closer.",
            direction: "The stripes run in different directions. Turn one of them.",
            spacing: "The stripes are not quite the same width. Hold both at the same distance.",
            detail: "The colours look alike, but the patterns may differ.",
            close: `${both}, but maybe not exactly the same.`,
            unsteady: "Hold them still for a moment."
        }[reason]}`;

    }


    // The answer most pictures agree on. When they don't agree, not sure.

    function settleResults(results) {

        const count = new Map();

        results.forEach(({ result }) =>
            count.set(result, (count.get(result) ?? 0) + 1)
        );

        const [result, times] = [...count].sort((a, b) => b[1] - a[1])[0];

        // One picture that says otherwise is allowed, but not for "match".

        const enough = result === "match"
            ? results.length
            : results.length - 1;

        return times >= enough
            ? results.findLast(item => item.result === result)
            : { result: "unsure", reason: "unsteady" };

    }


    // Both items in a picture: { left, right, problem }. "mirrored" is for a
    // camera that points at the user. The picture is not flipped, so the
    // user's left hand is then on its right side.

    function analysePair(pixels, width, height, mirrored) {

        const lab = readLab(pixels, width);

        const squares = getSquares(width, height);

        const background = findBackground(lab, width, squares);

        const items = squares.map(
            square => measureItem(lab, width, square, background)
        );

        const [left, right] = mirrored ? items.reverse() : items;

        return { left, right, problem: findProblem(left, right) };

    }


    function findProblem(left, right) {

        const states = [left.state, right.state];

        if (states.every(state => state === "ok")) {
            return null;
        }

        if (states.every(state => state === "missing")) {
            return "I can't see the items. Hold them up, one in each hand.";
        }

        if (states.includes("missing")) {
            return "I can only see one item. " +
                `Hold the one in your ${left.state === "missing" ? "left" : "right"} ` +
                "hand higher.";
        }

        const side = left.state === "ok" ? "right" : "left";

        return states.includes("blended")
            ? `The ${side} one is hard to tell from what is behind it. ` +
                "Hold them in front of something plain."
            : `Bring the ${side} one closer to the screen.`;

    }


    // "What colour is this?" The pixels are only the middle of the picture.

    function describeColour(pixels, size, light = 128) {

        const inside = readLab(pixels, size);

        const all = inside.map((_, index) => index);

        const { colours, pattern } = describePixels(all, inside, size);

        const text = describeItem({ colours, pattern })
            .replace(/ and plain$/, "");

        const doubt = light < LIMITS.dimLight
            ? " The light is dim, so the colour may be wrong."
            : "";

        return `${text[0].toUpperCase()}${text.slice(1)}.${doubt}`;

    }


    window.VisionColours = {

        LIMITS,

        toLab,

        difference,

        nameColour,

        getSquares,

        analysePair,

        compareItems,

        settleResults,

        describeItem,

        describeResult,

        describeColour

    };

})();
