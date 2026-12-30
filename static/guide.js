/* ==========================================
   VISIONVOICE — SPOKEN DIRECTIONS TO AN OBJECT

   Short orders a blind person can follow,
   said again until they arrive.
========================================== */

(() => {

    // Offsets run from -1 to 1. Right and up are positive, from the user's
    // point of view.
    const SIDE = 0.3;
    const FAR_SIDE = 0.65;
    const HIGH = 0.45;

    // How long before a new order, the same order again, and another
    // "I don't see it", in milliseconds.
    const CHANGE = 1200;
    const REPEAT = 3500;
    const SEARCH_REPEAT = 6000;

    // Sooner when it was in view a moment ago.
    const LOST = 2500;


    // "facing" is "user" for a camera that looks at them, such as a laptop's.
    // Then the object moves around them. Otherwise they hold the phone and
    // turn it.

    function direction({ offsetX, offsetY }, facing) {

        const user = facing === "user";

        if (Math.abs(offsetX) > SIDE) {

            const side = offsetX < 0 ? "left" : "right";

            const little = Math.abs(offsetX) <= FAR_SIDE;

            const words = user
                ? (little ? `A little to your ${side}.`
                    : `It's on your ${side}.`)
                : (little ? `A little ${side}.` : `Go ${side}.`);

            return { key: little ? `${side} a little` : side, words };

        }

        if (Math.abs(offsetY) > HIGH) {

            const up = offsetY > 0;

            const words = user
                ? (up ? "It's higher up." : "It's lower down.")
                : (up ? "Tilt your phone up." : "Tilt your phone down.");

            return { key: up ? "up" : "down", words };

        }

        return {
            key: "ahead",
            words: user
                ? "It's right in front of you."
                : "Straight ahead. Reach forward."
        };

    }


    // What to say when it is not in view. "last" is where it was, if it was
    // ever seen. "turn" counts the times this has been said.

    function searching(last, facing, turn = 0) {

        const user = facing === "user";

        if (last) {

            // It vanished from the middle, so it did not go any way.

            if (
                Math.abs(last.offsetX) <= SIDE &&
                Math.abs(last.offsetY) <= HIGH
            ) {
                return "I lost sight of it. Hold still.";
            }

            const sideways =
                Math.abs(last.offsetX) >= Math.abs(last.offsetY);

            const way = sideways
                ? (last.offsetX < 0 ? "left" : "right")
                : (last.offsetY > 0 ? "up" : "down");

            if (user) {
                return sideways
                    ? `It went to your ${way}.`
                    : `It went ${way}.`;
            }

            return sideways ? `Go back ${way}.` : `Tilt back ${way}.`;

        }

        const orders = user
            ? [
                "I don't see it yet. Turn slowly to your left.",
                "Now turn slowly to your right.",
                "I don't see it. Try lower, near the table."
            ]
            : [
                "I don't see it yet. Turn slowly to your right.",
                "Keep turning.",
                "Point your phone lower, at tables and the floor."
            ];

        return orders[turn % orders.length];

    }


    // Keeps track of what was said, so that orders are neither silent nor
    // endless. "say" speaks. "busy" means something else is being said.

    function createGuide(name, { say, now = () => Date.now() }) {

        const started = now();

        let last = null;

        let saidKey = null;

        let saidAt = -Infinity;

        let found = false;

        let turn = 0;

        return {

            // Returns the order, whether or not it was said aloud.
            seen(sighting, facing, busy = false) {

                last = sighting;

                turn = 0;

                const order = direction(sighting, facing);

                const wait = order.key === saidKey ? REPEAT : CHANGE;

                if (!busy && now() - saidAt >= wait) {

                    say(found
                        ? order.words
                        : `I see your ${name}. ${order.words}`);

                    found = true;
                    saidKey = order.key;
                    saidAt = now();

                }

                return order.words;

            },

            missing(facing, busy = false) {

                const since = now() - Math.max(saidAt, started);

                if (busy || since < (last ? LOST : SEARCH_REPEAT)) {
                    return null;
                }

                const words = searching(last, facing, turn);

                // After saying where it went, start searching again.
                if (last) {
                    last = null;
                } else {
                    turn++;
                }

                saidKey = null;
                saidAt = now();

                say(words);

                return words;

            }

        };

    }


    window.VisionGuide = {

        direction,

        searching,

        createGuide

    };

})();
