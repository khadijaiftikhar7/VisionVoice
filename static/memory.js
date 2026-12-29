
/* ==========================================
   VISIONVOICE — WHAT WAS SEEN EARLIER

   Remembers when each kind of object was last seen and
   what was next to it. Only names and times are kept, in
   this browser tab. Pictures never are.
========================================== */

(() => {

    const STORAGE_KEY = "visionvoice-sightings";

    const MAX_AGE = 12 * 60 * 60 * 1000;

    const REQUIRED_RESULTS = 3;

    // A result comes several times a second. Saving can wait.
    const SAVE_EVERY = 2000;

    const lastSighting =
        document.getElementById?.("lastSighting");


    // ======================================
    // PURE RULES, TESTED IN tests/test-memory.js
    // ======================================

    const NUMBERS = [
        "", "one", "two", "three", "four", "five", "six", "seven", "eight",
        "nine", "ten", "eleven", "twelve"
    ];


    function describeAge(age) {

        const minutes = Math.round(age / 60000);

        if (minutes < 1) {
            return "less than a minute ago";
        }

        if (minutes < 55) {
            return `${NUMBERS[minutes] ?? minutes} ` +
                `minute${minutes === 1 ? "" : "s"} ago`;
        }

        const hours = Math.max(1, Math.round(minutes / 60));

        return hours === 1
            ? "about an hour ago"
            : `about ${NUMBERS[hours] ?? hours} hours ago`;

    }


    // What is kept of a place. Left, right, above and below were only true
    // from where the camera was, so they become "near".

    function toPlace(relation) {

        if (!relation) {
            return null;
        }

        const word = ["on", "next to"].includes(relation.relation)
            ? relation.relation
            : "near";

        return `${word} ${relation.name}`;

    }


    // Sightings that are still worth telling. Anything odd in the storage
    // is dropped.

    function clean(sightings, now) {

        return Object.fromEntries(
            Object.entries(sightings ?? {}).filter(([, sighting]) =>
                Number.isFinite(sighting?.time) &&
                sighting.time <= now &&
                now - sighting.time <= MAX_AGE
            )
        );

    }


    function describeSighting({ name, time, place }, now) {

        const start = "I last saw " +
            `${window.VisionObjects.withArticle(name)} ` +
            describeAge(now - time);

        return place
            ? `${start}, ${place}.`
            : `${start}, but there was nothing near it to describe the place.`;

    }


    // Counts how often in a row each kind of object was seen, and reports
    // the ones that have been seen enough.

    function createWatcher() {

        let watched = new Map();

        return {

            see(objects) {

                const next = new Map();

                const seen = [];

                objects.forEach(object => {

                    // With two cups, the one the detector is surer about.

                    const sure = objects
                        .filter(other => other.label === object.label)
                        .reduce((best, other) =>
                            other.confidence > best.confidence ? other : best
                        );

                    if (object !== sure || object.label === "person") {
                        return;
                    }

                    const entry = watched.get(object.label) ?? {
                        count: 0,
                        settle: window.VisionRelations.createSteady()
                    };

                    entry.count++;

                    const relation = entry.settle(
                        window.VisionRelations.describeRelation(object, objects)
                    );

                    next.set(object.label, entry);

                    if (entry.count >= REQUIRED_RESULTS) {

                        seen.push({
                            label: object.label,
                            name: object.name,
                            place: toPlace(relation)
                        });

                    }

                });

                watched = next;

                return seen;

            },

            reset() {
                watched = new Map();
            }

        };

    }


    // ======================================
    // THE MEMORY ITSELF
    // ======================================

    const watcher = createWatcher();

    let sightings = load();

    let savedAt = 0;

    let forgotten = false;


    function load() {

        try {

            return clean(
                JSON.parse(window.sessionStorage.getItem(STORAGE_KEY)),
                Date.now()
            );

        } catch {

            return {};

        }

    }


    function save() {

        savedAt = Date.now();

        try {

            window.sessionStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(sightings)
            );

        } catch {

            // Without storage it lasts until the page is reloaded.

        }

    }


    document.addEventListener("visionvoice:detections", event => {

        const seen = watcher.see(event.detail.objects);

        if (!seen.length) {
            return;
        }

        const time = Date.now();

        seen.forEach(({ label, name, place }) => {
            sightings[label] = { name, place, time };
        });

        if (time - savedAt >= SAVE_EVERY) {
            save();
        }

    });

    document.addEventListener("visionvoice:ar-stopped", () => {

        watcher.reset();

        if (Object.keys(sightings).length) {
            save();
        }

    });

    window.addEventListener("pagehide", () => {

        if (Object.keys(sightings).length) {
            save();
        }

    });


    // The latest sighting of any of these labels, or null.

    function getSighting(labels) {

        sightings = clean(sightings, Date.now());

        return labels
            .map(label => sightings[label])
            .filter(Boolean)
            .sort((a, b) => b.time - a.time)[0] ?? null;

    }


    // ======================================
    // ANSWERS
    // ======================================

    function describeLastSeen(spokenName) {

        const target = window.VisionObjects.resolve(spokenName);

        if (!target) {

            return `I can't recognise ${window.VisionObjects.withArticle(
                String(spokenName).trim()
            )}, so I haven't noticed one.`;

        }

        const visible = window.VisionAR.getObjects().find(
            object => target.labels.includes(object.label)
        );

        if (visible) {

            const verb =
                window.VisionObjects.isPlural(visible.name) ? "are" : "is";

            return `The ${visible.name} ${verb} in view now, ` +
                `${visible.position}.`;

        }

        const sighting = getSighting(target.labels);

        if (sighting) {
            return describeSighting(sighting, Date.now());
        }

        const since = forgotten
            ? "since you asked me to forget"
            : "since you opened this page";

        const why = window.VisionObjects.needsSecond(target.labels)
            ? ` I only notice ${window.VisionObjects.isPlural(target.name)
                ? "them" : "one"} while searching for ${
                window.VisionObjects.isPlural(target.name) ? "them" : "it"}.`
            : window.VisionAR.isActive()
                ? ""
                : " I only notice things while object detection is on.";

        return "I haven't seen " +
            `${window.VisionObjects.withArticle(target.name)} ${since}.${why}`;

    }


    // Added to "Searching for phone." when the phone is not in view.

    function describeForSearch(target) {

        const sighting = getSighting(target.labels);

        if (!sighting) {
            return "";
        }

        const one =
            window.VisionObjects.isPlural(sighting.name) ? "some" : "one";

        const place = sighting.place ? `, ${sighting.place}` : "";

        return ` I last saw ${one} ` +
            `${describeAge(Date.now() - sighting.time)}${place}.`;

    }


    // Under the finder status. The clock time stays true while it is on
    // the page. "Two minutes ago" would not.

    function showForSearch(target) {

        const sighting = target && getSighting(target.labels);

        lastSighting.hidden = !sighting;

        if (sighting) {

            const time = new Date(sighting.time).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit"
            });

            setText(
                lastSighting,
                `Last seen at ${time}` +
                `${sighting.place ? `, ${sighting.place}` : ""}.`
            );

        }

    }


    function forget() {

        sightings = {};

        forgotten = true;

        watcher.reset();

        try {
            window.sessionStorage.removeItem(STORAGE_KEY);
        } catch {
            // There is nothing to remove.
        }

        showForSearch(null);

        speak("I have forgotten what I saw.");

    }


    document.getElementById?.("forgetBtn")?.addEventListener("click", () => {

        forget();

        setText(
            document.getElementById("settingsMessage"),
            "Sightings forgotten."
        );

    });


    window.VisionMemory = {

        describeLastSeen,

        describeForSearch,

        showForSearch,

        forget,

        rules: {
            describeAge,
            toPlace,
            clean,
            describeSighting,
            createWatcher
        }

    };

})();
