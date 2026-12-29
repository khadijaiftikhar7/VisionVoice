
/* ==========================================
   VISIONVOICE — OBJECTS THE FINDER CAN FIND

   The one list behind the search box, the spoken
   names and the "what can you find" reply.
========================================== */

(() => {

    // Each entry is [label, spoken name, other names people say]. Simple
    // plurals are handled by resolve(), so only irregular ones are listed.
    //
    // Entries without a fourth part are found by the first detector, and
    // their label must match it exactly. A fourth part lists the names the
    // second detector uses, and means only that one knows the object.
    //
    // Cars, traffic lights and other street objects are left out on
    // purpose. Offering them would suggest the app can judge a road. So are
    // weapons and cigarettes.

    const CATEGORIES = [

        {
            name: "Personal",
            spoken: "Personal things",
            examples: ["keys", "backpack"],
            objects: [
                ["backpack", "backpack", ["rucksack", "school bag"]],
                ["handbag", "handbag", ["hand bag", "purse"]],
                ["umbrella", "umbrella", []],
                ["suitcase", "suitcase", ["luggage", "travel bag"]],
                ["book", "book", ["notebook"]],
                ["scissors", "scissors", ["pair of scissors"]],
                ["toothbrush", "toothbrush", ["tooth brush"]],
                ["hair drier", "hair dryer", ["hair drier", "hairdryer", "hairdrier", "blow dryer"]],
                ["clock", "clock", ["wall clock", "alarm clock"]],
                ["keys", "keys", ["key", "door key", "house key", "car key"], ["Key"]],
                ["wallet", "wallet", ["billfold"], ["Wallet/Purse"]],
                ["glasses", "glasses", ["spectacles", "eyeglasses", "reading glasses", "sunglasses", "pair of glasses"], ["Glasses"]],
                ["watch", "watch", ["wristwatch", "wrist watch"], ["Watch"]],
                ["ring", "ring", [], ["Ring"]],
                ["comb", "comb", [], ["Comb"]],
                ["hat", "hat", ["cap"], ["Hat"]],
                ["belt", "belt", [], ["Belt"]],
                ["gloves", "gloves", ["glove"], ["Gloves"]],
                ["face mask", "face mask", ["mask"], ["Mask"]],
                ["shoes", "shoes", ["shoe", "sneakers", "sneaker", "trainers", "boots", "boot", "high heels", "pair of shoes"], ["Sneakers", "Leather Shoes", "Other Shoes", "Boots", "High Heels"]],
                ["slippers", "slippers", ["slipper", "sandals", "sandal", "flip flops"], ["Slippers", "Sandals"]]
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
                ["tv", "TV", ["t v", "television", "telly", "monitor"]],
                ["headphones", "headphones", ["headphone", "head phones", "headset"], ["Head Phone"]],
                ["earphones", "earphones", ["earphone", "earbuds", "earbud", "ear buds"], ["earphone"]],
                ["tablet", "tablet", ["ipad", "tablet computer"], ["Tablet"]],
                ["extension cord", "extension cord", ["extension lead", "power strip", "extension board"], ["Extension Cord"]],
                ["speaker", "speaker", ["loudspeaker"], ["Speaker"]],
                ["camera", "camera", [], ["Camera"]],
                ["calculator", "calculator", [], ["Calculator"]],
                ["router", "router", ["modem", "wifi router", "internet router"], ["Router/modem"]]
            ]
        },

        {
            name: "Desk",
            spoken: "Desk things",
            examples: ["pen", "stapler"],
            objects: [
                ["pen", "pen", ["pencil", "marker"], ["Pen/Pencil", "Marker"]],
                ["pencil case", "pencil case", ["pencil box", "pencil pouch"], ["Pencil Case"]],
                ["notepad", "notepad", ["note pad", "notepaper", "note paper"], ["Notepaper"]],
                ["folder", "folder", ["file folder"], ["Folder"]],
                ["stapler", "stapler", [], ["Stapler"]],
                ["tape", "tape", ["sticky tape", "scotch tape"], ["Tape"]],
                ["ruler", "ruler", ["tape measure", "measuring tape"], ["Tape Measure/Ruler"]]
            ]
        },

        {
            name: "Bathroom and laundry",
            spoken: "Bathroom and laundry things",
            examples: ["towel", "soap"],
            objects: [
                ["towel", "towel", [], ["Towel"]],
                ["soap", "soap", ["bar of soap"], ["Soap"]],
                ["tissues", "tissues", ["tissue", "napkin", "tissue box", "paper napkin"], ["Tissue", "Napkin"]],
                ["toilet paper", "toilet paper", ["toilet roll"], ["Toilet Paper"]],
                ["tap", "tap", ["faucet", "water tap"], ["Faucet"]],
                ["mirror", "mirror", [], ["Mirror"]],
                ["washing machine", "washing machine", ["washer", "tumble dryer"], ["Washing Machine/Drying Machine"]],
                ["hanger", "hanger", ["coat hanger", "clothes hanger"], ["Hanger"]],
                ["basket", "basket", ["laundry basket"], ["Basket"]]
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
                ["oven", "oven", ["cooker"]],
                ["toaster", "toaster", []],
                ["sink", "sink", ["wash basin", "washbasin"]],
                ["refrigerator", "fridge", ["refrigerator", "freezer"]],
                ["plate", "plate", ["dinner plate"], ["Plate"]],
                ["pot", "pot", ["cooking pot", "saucepan"], ["Pot"]],
                ["kettle", "kettle", ["electric kettle"], ["Kettle"]],
                ["teapot", "teapot", ["tea pot"], ["Tea pot"]],
                ["jug", "jug", ["water jug", "pitcher"], ["Jug"]],
                ["stove", "stove", ["gas stove", "hob", "induction cooker"], ["Gas stove", "Induction Cooker"]],
                ["blender", "blender", [], ["Blender"]],
                ["rice cooker", "rice cooker", [], ["Rice Cooker"]],
                ["chopping board", "chopping board", ["cutting board"], ["Cutting/chopping Board"]]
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
                ["cake", "cake", []],
                ["bread", "bread", ["loaf of bread"], ["Bread"]],
                ["egg", "egg", [], ["Egg"]],
                ["tomato", "tomato", ["tomatoes"], ["Tomato"]],
                ["potato", "potato", ["potatoes"], ["Potato"]],
                ["onion", "onion", [], ["Onion"]],
                ["lemon", "lemon", [], ["Lemon"]],
                ["mango", "mango", ["mangoes"], ["Mango"]],
                ["grapes", "grapes", ["grape", "bunch of grapes"], ["Grape"]],
                ["cucumber", "cucumber", [], ["Cucumber"]]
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
                ["bench", "bench", []],
                ["pillow", "pillow", ["cushion"], ["Pillow"]],
                ["lamp", "lamp", ["table lamp", "desk lamp"], ["Lamp"]],
                ["fan", "fan", ["electric fan"], ["Fan"]],
                ["bin", "bin", ["trash can", "dustbin", "rubbish bin", "trash bin", "waste bin"], ["Trash bin Can"]],
                ["box", "box", ["storage box", "cardboard box"], ["Storage box"]],
                ["stool", "stool", [], ["Stool"]],
                ["cupboard", "cupboard", ["cabinet", "shelf", "shelves"], ["Cabinet/shelf"]],
                ["power outlet", "power outlet", ["outlet", "socket", "plug socket", "wall socket", "power socket"], ["Power outlet"]],
                ["broom", "broom", [], ["Broom"]],
                ["mop", "mop", [], ["Mop"]],
                ["screwdriver", "screwdriver", ["screw driver"], ["Screwdriver"]],
                ["wheelchair", "wheelchair", ["wheel chair"], ["Wheelchair"]]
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


    // What the second detector calls the objects that the first one finds,
    // so that both name things the same way.

    const SHARED_NAMES = {
        "backpack": ["Backpack"],
        "handbag": ["Handbag/Satchel"],
        "umbrella": ["Umbrella"],
        "suitcase": ["Luggage"],
        "book": ["Book"],
        "scissors": ["Scissors"],
        "toothbrush": ["Toothbrush"],
        "hair drier": ["Hair Dryer"],
        "clock": ["Clock"],
        "cell phone": ["Cell Phone"],
        "laptop": ["Laptop"],
        "mouse": ["Mouse"],
        "keyboard": ["Keyboard"],
        "remote": ["Remote"],
        "tv": ["Monitor/TV"],
        "bottle": ["Bottle"],
        "cup": ["Cup"],
        "bowl": ["Bowl/Basin"],
        "fork": ["Fork"],
        "knife": ["Knife"],
        "spoon": ["Spoon"],
        "wine glass": ["Wine Glass"],
        "microwave": ["Microwave"],
        "oven": ["Oven"],
        "toaster": ["Toaster"],
        "sink": ["Sink"],
        "refrigerator": ["Refrigerator"],
        "banana": ["Banana"],
        "apple": ["Apple"],
        "orange": ["Orange/Tangerine"],
        "carrot": ["Carrot"],
        "sandwich": ["Sandwich"],
        "pizza": ["Pizza"],
        "cake": ["Cake"],
        "chair": ["Chair"],
        "couch": ["Couch"],
        "bed": ["Bed"],
        "dining table": ["Dinning Table", "Desk", "Coffee Table", "Side Table"],
        "toilet": ["Toilet"],
        "potted plant": ["Potted Plant"],
        "vase": ["Vase"],
        "bench": ["Bench"],
        "person": ["Person"],
        "cat": ["Cat"],
        "dog": ["Dog"],
        "teddy bear": ["Stuffed Toy"],
        "sports ball": ["Soccer", "Basketball", "Tennis", "Other Balls"]
    };


    // Words that fit two of the detector's types. The first label is the
    // one shown in the finder. Drinking glasses are often detected as
    // cups.

    const BROAD_NAMES = {
        "bag": ["backpack", "handbag"],
        "glass": ["cup", "wine glass"]
    };


    // Words that must not be taken as a plural. "Tablets" are usually
    // medicine, and must not send anyone to a tablet computer.

    const NOT_PLURALS = ["tablets"];


    // Real sizes in centimetres: usual, smallest and largest likely. Used
    // for rough distances. Objects that come in very different sizes, such
    // as a TV or a bag, are left out on purpose.

    const SIZES = {

        height: {
            "bottle": [23, 16, 32],
            "cup": [10, 7, 14],
            "wine glass": [20, 14, 25],
            "chair": [85, 75, 105],
            "refrigerator": [165, 120, 195]
        },

        longest: {
            "cell phone": [15, 13, 17],
            "laptop": [34, 28, 39],
            "keyboard": [44, 28, 47],
            "mouse": [11, 9, 13],
            "book": [22, 17, 30],
            "scissors": [18, 13, 23],
            "bowl": [16, 12, 24],
            "microwave": [48, 42, 56],
            "banana": [18, 14, 22],
            "apple": [8, 6, 10],
            "orange": [8, 6, 10],
            "plate": [25, 18, 30],
            "glasses": [14, 12, 16]
        },

        // Long and thin, so they may lie at any angle.

        length: {
            "remote": [18, 12, 24],
            "toothbrush": [19, 15, 21],
            "fork": [19, 15, 21],
            "knife": [22, 17, 32],
            "spoon": [17, 13, 22],
            "pen": [14, 12, 18]
        }

    };

    const sizes = new Map(
        Object.entries(SIZES).flatMap(([kind, objects]) =>
            Object.entries(objects).map(
                ([label, [usual, smallest, largest]]) =>
                    [label, { kind, usual, smallest, largest }]
            )
        )
    );


    const displayNames = new Map();

    const targets = new Map();

    // Objects only the second detector knows.
    const secondOnly = new Set();

    // From the second detector's names to our labels.
    const secondLabels = new Map();

    CATEGORIES.forEach(category => {

        category.objects.forEach(([label, name, aliases, secondNames]) => {

            displayNames.set(label, name);

            if (secondNames) {
                secondOnly.add(label);
            }

            (secondNames ?? SHARED_NAMES[label]).forEach(
                secondName => secondLabels.set(secondName, label)
            );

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


    // "Keys" and "glasses", but not "glass" or "bus".

    function isPlural(name) {

        return /[^su]s$/i.test(name);

    }


    function withArticle(name) {

        if (isPlural(name) || ["bread", "soap", "tape", "toilet paper"].includes(name)) {
            return name;
        }

        return `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`;

    }


    // True when the first detector does not know any of these labels.

    function needsSecond(labels) {

        return labels.every(label => secondOnly.has(label));

    }


    // The groups with only the objects that match what was typed. A match
    // at the start of a word counts, in any of the object's names.

    function search(text) {

        const typed = String(text).toLowerCase().trim();

        const fits = name =>
            ` ${name.toLowerCase()}`.includes(` ${typed}`);

        return CATEGORIES.map(category => ({

            name: category.name,

            objects: category.objects
                .filter(([, name, aliases]) =>
                    !typed || [name, ...aliases].some(fits)
                )
                .map(([label, name]) => ({ label, name }))

        })).filter(category => category.objects.length);

    }


    // ======================================
    // SPOKEN REPLIES
    // ======================================

    function describeUnsupported(spokenName) {

        const name = String(spokenName).toLowerCase().trim();

        return `I can't find ${withArticle(name)}. ` +
            "I can find things like a bottle, phone, keys or a chair.";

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

        isPlural,

        resolve,

        search,

        needsSecond,

        // { kind, usual, smallest, largest } in centimetres, or null.

        getSize(label) {
            return sizes.get(label) ?? null;
        },

        // Our label for a name the second detector uses, if it has one.

        fromSecond(name) {
            return secondLabels.get(name) ?? null;
        },

        describeUnsupported,

        describeCategories

    };

})();
