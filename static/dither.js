/* ==========================================
   VISIONVOICE: DOTTED PICTURES
   Shades simple 3D shapes and prints them as
   dots, like a newspaper photo. Decoration only.
========================================== */

window.VisionDither = (() => {

    // An 8 by 8 grid of thresholds. A dot is drawn where the picture is
    // darker than its threshold, which gives even shades from one colour.

    const BAYER = (() => {

        let grid = [[0]];

        while (grid.length < 8) {

            const size = grid.length;

            grid = Array.from({ length: size * 2 }, (_, y) =>
                Array.from({ length: size * 2 }, (_, x) =>
                    grid[y % size][x % size] * 4 +
                    [[0, 2], [3, 1]][y < size ? 0 : 1][x < size ? 0 : 1]
                )
            );

        }

        return grid.map(row => row.map(value => (value + 0.5) / 64));

    })();


    // tone(column, row) gives the share of ink, 0 to 1.

    function print(context, columns, rows, cell, color, tone) {

        context.fillStyle = color;

        for (let row = 0; row < rows; row++) {

            for (let column = 0; column < columns; column++) {

                const amount = tone(column, row);

                if (amount > BAYER[row % 8][column % 8]) {

                    // The darkest parts join up into solid ink.

                    const dot = amount > 0.9 ? cell : cell - 1;

                    context.fillRect(column * cell, row * cell, dot, dot);

                }

            }

        }

    }


    const EDGE = -1;

    // White dots on a dark page have to show the light, not the shade.

    function ink(light, dark) {

        if (light === EDGE) {
            return 0.95;
        }

        return 0.1 + 0.9 * (dark ? light : 1 - light);

    }


    // ======================================
    // THE BOTTLE
    // ======================================

    // Half its outline: [height, radius], top to bottom.

    const PROFILE = [
        [0.00, 0.105], [0.07, 0.105], [0.075, 0.125], [0.10, 0.125],
        [0.105, 0.095], [0.18, 0.10], [0.24, 0.14], [0.30, 0.20],
        [0.36, 0.235], [0.44, 0.24], [0.54, 0.222], [0.62, 0.222],
        [0.72, 0.24], [0.88, 0.24], [0.95, 0.23], [1.00, 0.205]
    ];

    const BOTTLE_WIDTH = 0.48;


    function bottleRadius(level) {

        const next = PROFILE.findIndex(([height]) => height >= level);

        if (next < 1) {
            return PROFILE[0][1];
        }

        const [from, small] = PROFILE[next - 1];
        const [to, large] = PROFILE[next];

        return small + (large - small) * (level - from) / (to - from);

    }


    // How light the bottle is at a point, or null beside it. x is the
    // distance from its middle and level the distance from its top, both
    // as a share of its height. spin turns the label. EDGE marks the
    // outline, which is always solid.

    function bottleLight(x, level, spin) {

        if (level < 0 || level > 1) {
            return null;
        }

        const radius = bottleRadius(level);
        const side = x / radius;

        if (Math.abs(side) > 1) {
            return null;
        }

        if (radius - Math.abs(x) < 0.009) {
            return EDGE;
        }

        // A soft window reflection on the left, a thin one on the right.

        const shine =
            0.95 * Math.exp(-(((side + 0.52) / 0.17) ** 2)) +
            0.45 * Math.exp(-(((side - 0.74) / 0.09) ** 2));

        const slope =
            (bottleRadius(Math.min(1, level + 0.02)) - radius) * 6;

        let light = 0.03 + shine + Math.max(0, slope) * (0.45 - side * 0.35);

        // The ridges of the cap and the gap beneath it.

        if (level < 0.1) {

            const turn = Math.asin(side) + spin;

            light = 0.03 + shine * 0.6 +
                (Math.sin(turn * 22) > 0.3 ? 0.4 : 0);

        } else if (level < 0.112) {

            light = 1;

        }

        // The label, with a target mark that turns with the bottle.

        if (level > 0.45 && level < 0.71) {

            const facing = Math.sqrt(1 - side * side);
            const turn = Math.asin(side) + spin;
            const across = Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.222;
            const down = level - 0.58;

            const far = Math.max(Math.abs(across), Math.abs(down));
            const near = Math.min(Math.abs(across), Math.abs(down));

            const mark = far < 0.026 ||
                (far > 0.062 && far < 0.082 && near > 0.03);

            light = mark ? 0 : 0.62 + 0.36 * facing - side * 0.22;

            if (level < 0.458 || level > 0.702) {
                light = 0;
            }

        }

        return Math.max(0, Math.min(1, light));

    }


    // ======================================
    // THE THREE CARD PICTURES
    // Each shape is a function that gives the distance to its surface.
    // ======================================

    const box = (x, y, z, w, h, d) => {

        const a = Math.abs(x) - w;
        const b = Math.abs(y) - h;
        const c = Math.abs(z) - d;

        return Math.min(Math.max(a, b, c), 0) +
            Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0));

    };

    const cylinder = (x, y, z, r, h) => {

        const a = Math.hypot(x, z) - r;
        const b = Math.abs(y) - h;

        return Math.min(Math.max(a, b), 0) +
            Math.hypot(Math.max(a, 0), Math.max(b, 0));

    };

    const ball = (x, y, z, r) => Math.hypot(x, y, z) - r;


    function mug(x, y, z, size) {

        x /= size;
        y /= size;
        z /= size;

        const cup = Math.max(
            cylinder(x, y - 0.8, z, 0.66, 0.78) - 0.02,
            -cylinder(x, y - 0.98, z, 0.55, 0.8)
        );

        const ring = Math.hypot(
            Math.hypot(x - 0.68, (y - 0.82) * 0.85) - 0.4,
            z
        ) - 0.1;

        const handle = Math.max(ring, 0.6 - Math.hypot(x, z));

        return Math.min(cup, handle) * size;

    }


    const SCENES = {

        mug: {
            turn: -0.5,
            tilt: 0.42,
            scale: 32,
            middle: 0.72,
            shape: (x, y, z) => mug(x, y, z, 1)
        },

        chair: {
            turn: 0.62,
            tilt: 0.34,
            scale: 25,
            middle: 1.12,
            shape(x, y, z) {

                const legs = box(
                    Math.abs(x) - 0.56, y - 0.5, Math.abs(z) - 0.56,
                    0.07, 0.5, 0.07
                );

                const seat = box(x, y - 1.04, z, 0.68, 0.07, 0.68);

                const posts = box(
                    Math.abs(x) - 0.58, y - 1.7, z + 0.58,
                    0.07, 0.68, 0.07
                );

                const slats = box(
                    x, Math.abs(y - 1.92) - 0.24, z + 0.58,
                    0.56, 0.13, 0.04
                );

                return Math.min(legs, seat, posts, slats);

            }
        },

        table: {
            turn: -0.42,
            tilt: 0.4,
            scale: 25,
            middle: 1.12,
            shape(x, y, z) {

                const top = box(x, y - 1.04, z, 1.5, 0.07, 0.85);

                const legs = box(
                    Math.abs(x) - 1.34, y - 0.5, Math.abs(z) - 0.7,
                    0.07, 0.5, 0.07
                );

                const pot = cylinder(x + 0.82, y - 1.38, z, 0.27, 0.27);

                const leaves = Math.min(
                    ball(x + 0.82, y - 2.0, z, 0.4),
                    ball(x + 1.14, y - 1.84, z - 0.1, 0.24),
                    ball(x + 0.5, y - 1.86, z + 0.05, 0.25)
                ) + 0.05 * Math.sin(x * 16) * Math.sin(y * 16) *
                    Math.sin(z * 16);

                const cup = mug(x - 0.08, y - 1.11, z - 0.35, 0.34);

                const books = Math.min(
                    box(x - 0.98, y - 1.2, z + 0.1, 0.36, 0.08, 0.5),
                    box(x - 0.94, y - 1.37, z + 0.1, 0.3, 0.07, 0.42)
                );

                return Math.min(top, legs, pot, leaves, cup, books);

            }
        }

    };

    const LIGHT = [-0.52, 0.72, 0.46];


    // Follows a straight line until it touches the shape or the floor.

    function march(shape, from, step, limit) {

        let gone = 0.02;

        for (let i = 0; i < 70 && gone < limit; i++) {

            const distance = shape(
                from[0] + step[0] * gone,
                from[1] + step[1] * gone,
                from[2] + step[2] * gone
            );

            if (distance < 0.008) {
                return gone;
            }

            gone += distance * 0.9;

        }

        return null;

    }


    // Works out the light for every dot: a number for the object,
    // "shadow" for shaded floor, or null.

    function shade({ turn, tilt, scale, middle, shape }, columns, rows) {

        const [sinTurn, cosTurn] = [Math.sin(turn), Math.cos(turn)];
        const [sinTilt, cosTilt] = [Math.sin(tilt), Math.cos(tilt)];

        const rotate = (x, y, z) => {

            const up = y * cosTilt + z * sinTilt;
            const deep = z * cosTilt - y * sinTilt;

            return [
                x * cosTurn + deep * sinTurn,
                up,
                -x * sinTurn + deep * cosTurn
            ];

        };

        const view = rotate(0, 0, -1);
        const lamp = rotate(...LIGHT);

        const result = [];
        const depth = [];

        for (let row = 0; row < rows; row++) {

            for (let column = 0; column < columns; column++) {

                const start = rotate(
                    (column + 0.5 - columns / 2) / scale,
                    (rows / 2 - row - 0.5) / scale,
                    6
                );

                start[1] += middle;

                const hit = march(shape, start, view, 14);

                const floor = view[1] < 0 ? -start[1] / view[1] : Infinity;

                const at = gone => start.map(
                    (value, axis) => value + view[axis] * gone
                );

                const onObject = hit !== null && hit < floor;

                depth.push(onObject ? hit : Infinity);

                if (onObject) {

                    const [x, y, z] = at(hit);
                    const e = 0.01;

                    const normal = [
                        shape(x + e, y, z) - shape(x - e, y, z),
                        shape(x, y + e, z) - shape(x, y - e, z),
                        shape(x, y, z + e) - shape(x, y, z - e)
                    ];

                    const length = Math.hypot(...normal) || 1;

                    const facing = normal.reduce(
                        (sum, value, axis) =>
                            sum + value / length * lamp[axis],
                        0
                    );

                    const point = [x, y, z].map(
                        (value, axis) => value + normal[axis] / length * 0.03
                    );

                    const covered =
                        facing > 0 && march(shape, point, lamp, 5) !== null;

                    result.push(
                        covered ? 0.06
                            : 0.04 + 0.96 * Math.max(0, facing) ** 1.3
                    );

                } else if (floor < Infinity) {

                    const point = at(floor);

                    const covered = march(shape, point, lamp, 5) !== null;

                    result.push(covered ? "shadow" : null);

                } else {

                    result.push(null);

                }

            }

        }

        return outline(result, depth, columns);

    }


    // Makes the outline solid, so pale sides do not fade into the page.
    // Where one thing passes in front of another, a gap separates them.

    function outline(light, depth, columns) {

        return light.map((value, index) => {

            if (typeof value !== "number") {
                return value;
            }

            const around = [-1, 1, -columns, columns].map(
                next => depth[index + next] ?? Infinity
            );

            return around.some(near => near < depth[index] - 0.22) ? null
                : around.includes(Infinity) ? EDGE
                : value;

        });

    }


    const shaded = {};

    // Draws one of the pictures to fill a canvas of a fixed size.

    function picture(canvas, name, { color, dark }) {

        const cell = 3;
        const width = Number(canvas.dataset.width);
        const height = Number(canvas.dataset.height);
        const ratio = Math.min(window.devicePixelRatio || 1, 2);

        const columns = Math.floor(width / cell);
        const rows = Math.floor(height / cell);

        const light = shaded[name] ??= shade(SCENES[name], columns, rows);

        canvas.width = width * ratio;
        canvas.height = height * ratio;

        const context = canvas.getContext("2d");

        context.scale(ratio, ratio);

        print(context, columns, rows, cell, color, (column, row) => {

            const value = light[row * columns + column];

            return value === null ? 0
                : value === "shadow" ? 0.2
                : ink(value, dark);

        });

    }


    return { print, ink, bottleLight, BOTTLE_WIDTH, picture };

})();
