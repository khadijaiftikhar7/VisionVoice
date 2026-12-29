
/* ==========================================
   VISIONVOICE — LANDMARKS

   Says where an object is by naming something near it,
   such as "right of the laptop". Everything here works on
   boxes that spatial.js has already turned to match the
   user's own left and right.
========================================== */

(() => {

    // Large things that stay where they are. They make better landmarks
    // than a cup, which may have moved.

    const STEADY = new Set([
        "laptop", "tv", "dining table", "couch", "bed", "refrigerator",
        "chair", "bench", "sink", "oven", "stove", "microwave", "toilet",
        "washing machine", "cupboard", "potted plant"
    ]);

    // Things that other things stand on.

    const SURFACES = new Set([
        "dining table", "bed", "couch", "chair", "bench"
    ]);

    // They walk away.

    const NEVER = new Set(["person", "cat", "dog"]);

    // A surface must be this many times larger than what stands on it.
    const SURFACE_SIZE = 3;

    // "Next to" means a gap of less than this part of the object's width.
    const NEXT_TO = 0.5;

    // Boxes that cover each other by more than this say only that one is
    // in front of the other. A flat picture can't tell which.
    const OVERLAP = 0.5;

    const REQUIRED_RESULTS = 3;


    // How two boxes lie: the empty space between them sideways and up and
    // down, and how much of the smaller one is covered.

    function measureGap(a, b) {

        const [ax, ay, aw, ah] = a;
        const [bx, by, bw, bh] = b;

        const sideways = Math.max(bx - (ax + aw), ax - (bx + bw));
        const upright = Math.max(by - (ay + ah), ay - (by + bh));

        const shared =
            Math.max(0, -sideways) * Math.max(0, -upright);

        return {
            sideways,
            upright,
            gap: Math.hypot(Math.max(0, sideways), Math.max(0, upright)),
            covered: shared / Math.min(aw * ah, bw * bh)
        };

    }


    function standsOn(target, landmark) {

        const [x, y, width, height] = target.bbox;
        const [left, top, across, down] = landmark.bbox;

        const middle = x + width / 2;
        const bottom = y + height;

        return SURFACES.has(landmark.label) &&
            across * down >= SURFACE_SIZE * width * height &&
            middle >= left && middle <= left + across &&
            bottom >= top && bottom <= top + down;

    }


    // The place of one object seen from another, or null if it can't be
    // said. The words are "on", "next to", "left of", "right of", "above"
    // and "below".

    function getRelation(target, landmark) {

        if (standsOn(target, landmark)) {
            return { relation: "on", gap: 0 };
        }

        const { sideways, upright, gap, covered } =
            measureGap(target.bbox, landmark.bbox);

        const [, , width, height] = landmark.bbox;

        // Too far apart for one to help find the other.

        if (covered > OVERLAP || gap > Math.max(width, height)) {
            return null;
        }

        if (gap < target.bbox[2] * NEXT_TO) {
            return { relation: "next to", gap };
        }

        const centre = ([x, y, w, h]) => [x + w / 2, y + h / 2];

        const [targetX, targetY] = centre(target.bbox);
        const [landmarkX, landmarkY] = centre(landmark.bbox);

        const relation = sideways > upright
            ? targetX < landmarkX ? "left of" : "right of"
            : targetY < landmarkY ? "above" : "below";

        return { relation, gap };

    }


    // "the laptop", or "a chair" when there are several.

    function nameLandmark(landmark, objects) {

        const count = objects.filter(
            object => object.label === landmark.label
        ).length;

        return count > 1
            ? window.VisionObjects.withArticle(landmark.name)
            : `the ${landmark.name}`;

    }


    // The most useful landmark for an object: { relation, label, name,
    // text }, or null. "text" is ready to say, such as "next to the
    // laptop".

    function describeRelation(target, objects) {

        const rank = ({ landmark, relation }) => {

            if (!STEADY.has(landmark.label)) {
                return 3;
            }

            // "Next to the laptop" narrows it down more than "on the table".

            return { "next to": 0, on: 1 }[relation] ?? 2;

        };

        const [best] = objects

            .filter(object =>
                object.label !== target.label &&
                !NEVER.has(object.label)
            )

            .map(landmark => ({
                landmark,
                ...getRelation(target, landmark)
            }))

            .filter(found => found.relation)

            .sort((a, b) => rank(a) - rank(b) || a.gap - b.gap);

        if (!best) {
            return null;
        }

        const name = nameLandmark(best.landmark, objects);

        return {
            relation: best.relation,
            label: best.landmark.label,
            name,
            text: `${best.relation} ${name}`
        };

    }


    // Up to three things near an object, the closest first, each as
    // { name, relation }.

    function findNearby(target, objects, limit = 3) {

        return objects

            .filter(object =>
                object.label !== target.label &&
                !NEVER.has(object.label)
            )

            .map(object => ({ object, ...getRelation(object, target) }))

            .filter(found => found.relation)

            .sort((a, b) => a.gap - b.gap)

            .slice(0, limit)

            .map(({ object, relation }) => ({ name: object.name, relation }));

    }


    function describeNearby(target, objects) {

        const nearby = findNearby(target, objects);

        if (!nearby.length) {
            return `I can't see anything I know near the ${target.name}.`;
        }

        const words = nearby.map(({ name, relation }, index) => {

            const verb = window.VisionObjects.isPlural(name) ? "are" : "is";

            // The object is named once, then "it" is enough.

            const place = index ? "it" : `the ${target.name}`;

            return `${window.VisionObjects.withArticle(name)} ${verb} ` +
                `${relation} ${place}`;

        });

        const last = words.pop();

        const text = words.length
            ? `${words.join(", ")} and ${last}.`
            : `${last}.`;

        return text[0].toUpperCase() + text.slice(1);

    }


    // Trusts an answer only after several results in a row agree. Give it
    // each result. It returns the last trusted one, which stays until
    // another has been confirmed. "key" says when two are the same.

    function createSteady(key = value => value?.text ?? "") {

        let trusted = null;
        let candidate = null;
        let count = 0;

        return value => {

            const next = key(value);

            count = next === candidate ? count + 1 : 1;

            candidate = next;

            if (count >= REQUIRED_RESULTS) {
                trusted = value;
            }

            return trusted;

        };

    }


    window.VisionRelations = {

        describeRelation,

        findNearby,

        describeNearby,

        createSteady

    };

})();
