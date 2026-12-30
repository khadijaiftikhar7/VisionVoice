
/* ==========================================
   VISIONVOICE — MY THINGS

   Its job: learn the user's own things, such as
   their wallet or medicine bottle, and find or
   recognise that exact one later.

   Three small pictures of each thing are kept in
   this browser. They are sent to Google Gemini
   only to learn, find or check a thing.
========================================== */

(() => {

    const STORE = "visionvoice-my-things";

    const MOST_THINGS = 10;

    const PHOTOS = 3;

    // Looks before giving up a search. Each takes about two seconds.
    const LOOKS = 24;

    const list = document.getElementById("thingList");

    const nameInput = document.getElementById("thingName");

    const task = window.VisionShot.createTask("Okay, I stopped.");

    let things = load();

    // The name of the last search, for "look again".
    let lastSearch = null;


    // ======================================
    // NAMES AND STORAGE
    // ======================================

    // "My Wallet." becomes "wallet". Empty when it can't be a name.

    function cleanName(spoken) {

        const name = String(spoken ?? "")
            .toLowerCase()
            .replace(/[.?!,]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .replace(/^(?:(?:call it|it is|its|this is) )?(?:(?:my|the|a|an) )?/, "");

        return /^[\p{L}\p{M}\p{N}' -]{1,40}$/u.test(name) ? name : "";

    }


    function find(spoken, from = things) {

        const name = cleanName(spoken);

        const single = word => word.replace(/s$/, "");

        return name
            ? from.find(thing => single(thing.name) === single(name)) ?? null
            : null;

    }


    function load() {

        try {

            const saved = JSON.parse(localStorage.getItem(STORE));

            return Array.isArray(saved)
                ? saved.filter(thing => thing?.name && thing.photos?.length)
                : [];

        } catch {

            return [];

        }

    }


    // False when the browser has no room or does not allow it.

    function save(changed) {

        try {

            localStorage.setItem(STORE, JSON.stringify(changed));

        } catch {

            return false;

        }

        things = changed;

        render();

        return true;

    }


    function render() {

        list?.replaceChildren(...things.map(thing => {

            const item = document.createElement("li");

            const button = document.createElement("button");

            button.type = "button";
            button.className = "btn";
            button.textContent = `Forget ${thing.name}`;
            button.addEventListener("click", () => forget(thing.name));

            item.append(
                `${thing.name}: ${thing.description || "no description"} `,
                button
            );

            return item;

        }));

    }


    function joinNames(names) {

        const all = [...names];

        const last = all.pop();

        return all.length ? `${all.join(", ")} and ${last}` : last;

    }


    function tellThings() {

        speak(
            things.length
                ? `You have taught me: ${joinNames(things.map(t => t.name))}.`
                : "You have not taught me any of your things yet. " +
                    "Hold one up and say remember this."
        );

    }
function forgetAll() {

    if (!things.length) {
        speak("You have not taught me any objects yet.");
        return;
    }

    task.dismiss();

    const count = things.length;

    if (!save([])) {
        speak("I could not remove your remembered objects.");
        return;
    }

    lastSearch = null;

    speak(
        `I have forgotten all ${count} of your remembered objects.`
    );
}

   function forget(spoken) {

    const thing = find(spoken);

    if (!thing) {
        speak(
            `I don't remember your ${cleanName(spoken) || "object"}.`
        );
        return;
    }

    task.dismiss();

    if (!save(things.filter(other => other !== thing))) {
        speak(`I could not forget your ${thing.name}.`);
        return;
    }

    if (lastSearch === thing.name) {
        lastSearch = null;
    }

    speak(`I have forgotten your ${thing.name}.`);
}


    // ======================================
    // LEARNING
    // ======================================

    function askName() {

        if (!window.VisionVoice.ask(
            "What should I call it?", remember, { anything: true }
        )) {
            nameInput.focus();
        }

    }


    function remember(spoken) {

        if (!spoken) {
            askName();
            return;
        }

        const name = cleanName(spoken);

        if (!name) {
            speak("I did not catch a name. Say remember this, then the name.");
            return;
        }

        const others = things.filter(thing => thing !== find(name));

        if (others.length >= MOST_THINGS) {
            speak(
                `I can remember ${MOST_THINGS} things. ` +
                "Say forget my, and a name, to make room."
            );
            return;
        }

        return task.run(async signal => {

            const where =
                document.documentElement.dataset.cameraFacing === "user"
                    ? `Hold your ${name} in front of your face.`
                    : `Hold your phone one hand away from your ${name}.`;

            speak(
                `${where} I will take three pictures. Turn it a little ` +
                "after each tone."
            );

            const photos = [];

            for (let i = 0; i < PHOTOS; i++) {

                await window.VisionShot.settle(signal, 1200);

                photos.push(window.VisionShot.capture(640, 0.8));

                window.VisionAssist.sound("heard");

            }

            speak("Got them. Checking.");

            const result = await window.VisionShot.post("/learn", {
                name, image: photos[0], more: photos.slice(1)
            }, signal);

            if (!result.seen) {

                speak(
                    "I could not see it clearly, so I did not save it. " +
                    "Hold it closer, in good light, and try again."
                );

                return;

            }

            const thing =
                { name, description: result.description, photos };

            if (!save([...others, thing])) {
                speak("This browser would not let me save it.");
                return;
            }

            // Reading it back is how the user knows the right thing was
            // learned.

            speak(
                `Saved your ${name}. I saw ${result.description}. ` +
                `Say find my ${name} at any time.`
            );

        });

    }


    // ======================================
    // FINDING
    // ======================================

    function search(spoken) {

        const thing = find(spoken);

        if (!thing) {
            return;
        }

        const { name, photos } = thing;

        lastSearch = name;

        return task.run(async signal => {

            speak(`Looking for your ${name}.`);

            const guide = window.VisionGuide.createGuide(name, {
                say: speak
            });

            let found = false;

            let ahead = 0;

            for (let look = 1; look <= LOOKS; look++) {

                await window.VisionShot.settle(signal, 700);

                const video = document.getElementById("cameraVideo");

                const { videoWidth: width, videoHeight: height } = video;

                const facing = document.documentElement.dataset.cameraFacing;

                const result = await window.VisionShot.post("/find-mine", {
                    name, photos, image: window.VisionShot.capture(1024)
                }, signal);

                const busy = window.VisionVoice.isBusy();

                if (result.found) {

                    const [object] = window.VisionSpatial.processDetections(
                        [window.VisionSpatial.fromGeminiBox(
                            result.box, name, width, height
                        )],
                        width, height, { mirrored: facing === "user" }
                    );

                    found = true;

                    guide.seen(object, facing, busy);

                    navigator.vibrate?.(80);

                    // Twice straight ahead: they have it.

                    ahead = window.VisionGuide.direction(object, facing)
                        .key === "ahead" ? ahead + 1 : 0;

                    if (ahead >= 2) {
                        return;
                    }

                } else {

                    ahead = 0;

                    guide.missing(facing, busy);

                }

            }

            if (!found) {
                speak(
                    `I could not find your ${name}. ` +
                    "Say look again to try once more."
                );
            }

        });

    }


    // ======================================
    // WHICH OF MY THINGS IS THIS?
    // ======================================

    // With a name, "is this my wallet?". Without, "which of my things?".

    function identify(spoken) {

        const wanted = spoken ? find(spoken) : null;

        if (spoken && !wanted) {
            speak(
                `I have not learned your ${cleanName(spoken) || "thing"}. ` +
                "Hold it up and say remember this."
            );
            return;
        }

        if (!things.length) {
            tellThings();
            return;
        }

        return task.run(async signal => {

            speak("Hold it up. Keep still.");

            await window.VisionShot.settle(signal, 700);

            const { name } = await window.VisionShot.post("/which", {
                image: window.VisionShot.capture(1024),
                things: (wanted ? [wanted] : things)
                    .map(thing => ({ name: thing.name, photo: thing.photos[0] }))
            }, signal);

            if (name) {
                speak(wanted ? `Yes, this looks like your ${name}.`
                    : `This looks like your ${name}.`);
            } else {
                speak(wanted
                    ? `I don't think this is your ${wanted.name}.`
                    : "I don't think this is one of the things you taught me.");
            }

        });

    }


    document.getElementById("rememberBtn")
        ?.addEventListener("click", askName);

    document.getElementById("thingForm")
        ?.addEventListener("submit", event => {

            event.preventDefault();

            remember(nameInput.value);

            nameInput.value = "";

        });

    window.addEventListener("pagehide", () => task.dismiss());

    render();


    window.VisionMine = {

        remember,

        find: search,

        identify,

        forget,

forgetAll,

tellThings,

        cleanName,

        has: spoken => !!find(spoken),

        // Was the last search for one of these? Used by "look again".

        lookAgain() {

            if (!lastSearch) {
                return false;
            }

            search(lastSearch);

            return true;

        },

        forgetSearch() {
            lastSearch = null;
        },

        isBusy: () => task.isBusy(),

        cancel: () => task.cancel(),

        dismiss: () => task.dismiss()

    };

})();
