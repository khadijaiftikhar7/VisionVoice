
/* ==========================================
   VISIONVOICE — OBJECTS THE FINDER CAN FIND

   The one list behind the dropdown, the spoken
   names and the "what can you find" reply.
========================================== */

(() => {

    // Each entry is [model label, spoken name, other names people say].
    // The label must match the detector exactly. Simple plurals are
    // handled by resolve(), so only irregular ones are listed.
    //
    // Cars, traffic lights and other street objects are left out on
    // purpose. Offering them would suggest the app can judge a road.

    const CATEGORIES = [

        {
            name: "Personal",
            spoken: "Personal things",
            examples: ["backpack", "umbrella"],
            objects: [
                ["backpack", "backpack", ["rucksack", "school bag"]],
                ["handbag", "handbag", ["hand bag", "purse"]],
                ["umbrella", "umbrella", []],
                ["suitcase", "suitcase", ["luggage", "travel bag"]],
                ["book", "book", ["notebook"]],
                ["scissors", "scissors", ["pair of scissors"]],
                ["toothbrush", "toothbrush", ["tooth brush"]],
                ["hair drier", "hair dryer", ["hair drier", "hairdryer", "hairdrier", "blow dryer"]],
                ["clock", "clock", ["wall clock", "alarm clock"]]
            ]
        },

        {
            name: "Electronics",
            spoken: "Electronics",
            examples: ["cell phone", "laptop"],
            objects: [
                ["cell phone", "phone", ["cell phone", "cellphone", "mobile", "mobile phone", "smartphone"]],
                ["laptop", "laptop", ["computer", "laptop computer"]],
                ["mouse", "mouse", ["computer mouse"]],
                ["keyboard", "keyboard", ["computer keyboard"]],
                ["remote", "remote", ["remote control", "tv remote"]],
                ["tv", "TV", ["t v", "television", "telly", "monitor"]]
            ]
        },

        {
            name: "Kitchen",
            spoken: "Kitchen things",
            examples: ["cup", "microwave"],
            objects: [
                ["bottle", "bottle", ["water bottle"]],
                ["cup", "cup", ["mug", "coffee cup", "tea cup", "coffee mug"]],
                ["bowl", "bowl", []],
                ["fork", "fork", []],
                ["knife", "knife", ["knives"]],
                ["spoon", "spoon", ["teaspoon", "tablespoon"]],
                ["wine glass", "wine glass", []],
                ["microwave", "microwave", ["microwave oven"]],
                ["oven", "oven", ["cooker", "stove"]],
                ["toaster", "toaster", []],
                ["sink", "sink", ["wash basin", "washbasin"]],
                ["refrigerator", "fridge", ["refrigerator", "freezer"]]
            ]
        },

        {
            name: "Food",
            spoken: "Food",
            examples: ["banana", "apple"],
            objects: [
                ["banana", "banana", []],
                ["apple", "apple", []],
                ["orange", "orange", []],
                ["carrot", "carrot", []],
                ["sandwich", "sandwich", []],
                ["pizza", "pizza", []],
                ["cake", "cake", []]
            ]
        },

        {
            name: "Home",
            spoken: "Things around the home",
            examples: ["chair", "bed"],
            objects: [
                ["chair", "chair", ["seat"]],
                ["couch", "couch", ["sofa", "settee"]],
                ["bed", "bed", []],
                ["dining table", "table", ["dining table", "desk"]],
                ["toilet", "toilet", []],
                ["potted plant", "plant", ["potted plant", "house plant", "houseplant", "pot plant"]],
                ["vase", "vase", ["flower vase"]],
                ["bench", "bench", []]
            ]
        },

        {
            name: "Other",
            spoken: "Others",
            examples: ["person", "cat"],
            objects: [
                ["person", "person", ["people", "someone", "somebody", "anyone", "man", "woman", "child"]],
                ["cat", "cat", ["kitten"]],
                ["dog", "dog", ["puppy", "puppies"]],
                ["teddy bear", "teddy bear", ["teddy", "soft toy"]],
                ["sports ball", "ball", ["sports ball", "football", "basketball", "tennis ball"]]
            ]
        }

    ];


    // Words that fit two of the detector's types. The first label is the
    // one shown in the dropdown. Drinking glasses are often detected as
    // cups.

    const BROAD_NAMES = {
        "bag": ["backpack", "handbag"],
        "glass": ["cup", "wine glass"]
    };


    // "Find my glasses" means spectacles, which the detector does not
    // know. It must not send anyone to a wine glass.

    const NOT_PLURALS = ["glasses"];


    const displayNames = new Map();

    const targets = new Map();

    CATEGORIES.forEach(category => {

        category.objects.forEach(([label, name, aliases]) => {

            displayNames.set(label, name);

            [name, ...aliases].forEach(alias => {
                targets.set(alias.toLowerCase(), { name, labels: [label] });
            });

        });

    });

    Object.entries(BROAD_NAMES).forEach(([name, labels]) => {
        targets.set(name, { name, labels });
    });


    // Labels the finder does not offer keep the detector's own name.

    function displayName(label) {

        return displayNames.get(label) ?? label;

    }


    // Turns what someone said into { name, labels }, or null.

    function resolve(spokenName) {

        const name = String(spokenName).toLowerCase().trim();

        if (NOT_PLURALS.includes(name)) {
            return null;
        }

        return targets.get(name) ||
            targets.get(name.replace(/s$/, "")) ||
            targets.get(name.replace(/es$/, "")) ||
            null;

    }


    function withArticle(name) {

        // Plurals such as "keys", but not "glass" or "bus".

        if (/[^su]s$/i.test(name)) {
            return name;
        }

        return `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`;

    }


    // ======================================
    // SPOKEN REPLIES
    // ======================================

    function describeUnsupported(spokenName) {

        const name = String(spokenName).toLowerCase().trim();

        return `I can't find ${withArticle(name)} yet. ` +
            "I can find things like a bottle, phone, bag or chair.";

    }


    function describeCategories() {

        const groups = CATEGORIES.map(category => {

            const examples = category.examples.map(
                label => withArticle(displayName(label))
            );

            return `${category.spoken}, like ${examples.join(" or ")}.`;

        });

        return `I can find ${displayNames.size} kinds of object. ` +
            groups.join(" ");

    }


    window.VisionObjects = {

        // For building lists: [{ name, objects: [{ label, name }] }]

        categories: CATEGORIES.map(category => ({

            name: category.name,

            objects: category.objects.map(([label, name]) => ({
                label,
                name
            }))

        })),

        displayName,

        withArticle,

        resolve,

        describeUnsupported,

        describeCategories

    };

})();
