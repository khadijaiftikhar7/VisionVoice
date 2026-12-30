const assert = require("node:assert/strict");

const load = require("./load");

const { VisionCommands } = load("commands.js");

const check = (text, intent, argument = null) => {
    const parsed = VisionCommands.parse(text);
    assert.equal(parsed?.intent ?? null, intent, text);
    if (argument) {
        assert.equal(parsed.argument, argument, text);
    }
};


// Finding

check("Find my bottle", "find", "bottle");
check("Where is my phone?", "find", "phone");
check("Where's the remote?", "find", "remote");
check("Where are my scissors?", "find", "scissors");
check("Find some oranges", "find", "oranges");
check("Can you find my keys", "find", "keys");
check("Please look for a wine glass", "find", "wine glass");
check("Cancel search", "cancel_search");

check("What can you find?", "findable");
check("What can I find?", "findable");
check("What objects can you find?", "findable");


// Commands that existed before

check("Start camera", "camera_on");
check("Stop camera", "camera_off");
check("Enable AR", "ar_on");
check("Disable AR", "ar_off");
check("Describe my surroundings", "describe");
check("What can you see?", "objects");
check("What objects can you see?", "objects");
check("What is on my left?", "direction", "left");
check("What is on the right?", "direction", "right");
check("What is in the centre?", "direction", "centre");
check("Keep it brief", "brief");
check("More details", "detailed");
check("Repeat", "repeat");
check("Enable high contrast", "theme_contrast");
check("Increase text size", "text_large");
check("Help", "help");
check("Go to sleep", "sleep");
check("Bananas", null);


// High, low and middle

check("What is at the top?", "direction", "top");
check("What's at the bottom?", "direction", "bottom");
check("What is in the middle?", "direction", "middle");


// Beacon

check("Beacon on", "beacon_on");
check("Turn on the beacon", "beacon_on");
check("Turn the beacon off", "beacon_off");
check("Beacon off", "beacon_off");
check("Bacon off", "beacon_off");
check("Beacon louder", "beacon_louder");
check("Make the beacon louder", "beacon_louder");
check("Beacon quieter", "beacon_quieter");


// Camera coach

check("Check my camera", "check_picture");
check("Check the camera", "check_picture");
check("Is the picture okay?", "check_picture");
check("Is the picture OK?", "check_picture");
check("Am I in the frame?", "check_person");
check("Am I in frame?", "check_person");


// Asking Gemini about other things

check("Find my socks", "find", "socks");
check("Yes", "yes");
check("Yes please", "yes");
check("No", "no");
check("No, thank you", "no");
check("Look again", "look_again");


// Reading

check("Read this", "read");
check("What does this say?", "read");
check("Read the label", "read");
check("Read the letter", "read");
check("Read text", "read");
check("What is the expiry date?", "read_dates");
check("When does this expire?", "read_dates");
check("Read it again", "read_again");
check("Next", "read_next");
check("Spell that", "read_spell");
check("Stop", "stop");
check("Say that again", "repeat");
check("Stop talking", "speech_stop");


// Landmarks and memory

check("Where did I last see my phone?", "last_seen", "phone");
check("When did you last see my phone?", "last_seen", "phone");
check("Where did you see the remote last?", "last_seen", "remote");
check("What is near my laptop?", "near", "laptop");
check("What is next to the laptop?", "near", "laptop");
check("What's near the wine glass?", "near", "wine glass");
check("Forget what you saw", "forget");


// Distance

check("How far is my bottle?", "distance", "bottle");
check("How far away is the chair?", "distance", "chair");
check("What is closest?", "closest");
check("What's the closest object?", "closest");
check("Which is closer, the bottle or the cup?", "closer", "bottle");
assert.equal(
    VisionCommands.parse("Which is closer, the bottle or the cup?").second,
    "cup"
);


// Never answered as if the app could know

[
    "Is it safe to walk?",
    "Is it safe?",
    "Is the path clear?",
    "Can I cross the road?",
    "Are there any stairs?",
    "Is there a step in front of me?",
    "Is there anything in my way?",
    "Is anything ahead?"
].forEach(text => check(text, "unsafe"));

check("What is in front of me?", "describe");


// Matching and colours. "Find my socks" is still a search.

check("Match my socks", "match");
check("Do these match?", "match");
check("Are these a pair?", "match");
check("Do these socks match?", "match");
check("Compare two items", "match");
check("Stop matching", "match_stop");
check("What colour is this?", "colour");
check("What color is my shirt?", "colour");
check("Find my socks", "find", "socks");
check("Find a match", "find", "match");


// Hand guidance

check("Guide my hand to the bottle", "guide", "bottle");
check("Help me grab my bottle", "guide", "bottle");
check("Help me reach the cup", "guide", "cup");
check("Guide my hand", "guide");
check("Stop guiding", "guide_stop");
check("Help", "help");


// One word is enough for the main actions

check("Read", "read");
check("Compare", "match");
check("Which is which?", "match");
check("What am I holding?", "match");
check("Colour", "colour");
check("Describe", "describe");
check("Find", "find_ask");


// Questions of the user's own

check("Ask what is the total", "ask", "what is the total");
check("Ask about this", "ask");
check("Question", "ask");
check("New picture", "new_picture");


// My things

check("Remember this as my wallet", "remember", "wallet");
check("Remember this", "remember");
check("This is my medicine bottle", "remember", "medicine bottle");
check("Is this my wallet?", "check_thing", "wallet");
check("Which of my things is this?", "which_thing");
check("Forget my wallet", "forget_thing", "wallet");
check("Forget everything", "forget");
check("What are my things?", "my_things");
check("Find my wallet", "find", "wallet");


// Money

check("What note is this?", "money");
check("How much money is this?", "money");
check("Money", "money");
check("Count my money", "money_count");
check("Add", "money_add");
check("What is the total?", "money_total");
check("Remove last", "money_remove");
check("Clear total", "money_clear");


// Urdu

check("Speak Urdu", "urdu");
check("اردو", "urdu");
check("انگلش", "english");
check("پڑھو", "read");
check("موازنہ کرو", "match");
check("پیسے", "money");
check("رکو۔", "stop");
check("میرا فون ڈھونڈو", "find", "فون");
check("دوبارہ دیکھو", "look_again");
check("اگلا", "read_next");


// Aiming help

check("Take it now", "take_now");
check("Take the picture", "take_now");

// Natural phrasing regression tests.
for (const text of ["What is the total amount now?", "How much money do I have?", "How much have I counted so far?", "Tell me my total balance", "How much did we count?", "Could you please tell me the total in rupees?", "کل رقم بتائیں"]) check(text, "money_total");
check("Add that too", "money_add");
check("Count all these notes", "money_count");
check("Help me find my watch", "find", "watch");
check("I'm looking for my socks", "find", "socks");
check("What is around me?", "describe");
check("Tell me what's written here", "read");
check("Do they look alike?", "match");
check("Tell me its color", "colour");
check("Turn the camera off", "camera_off");
check("Never mind", "stop");
check("What is the total price?", null);
check("Can I cross the road?", "unsafe");
const contextual = load({VisionMoney:{hasTotal:()=>true}}, "commands.js").VisionCommands;
assert.equal(contextual.parse("How much now?").intent, "money_total");
