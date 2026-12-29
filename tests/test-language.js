const assert = require("node:assert/strict");

const load = require("./load");

const sent = [];

// A pretend server that "translates" by putting a letter in front.

const fetch = async (route, { body }) => {
    const [text] = JSON.parse(body).texts;
    sent.push(text);
    return { ok: true, json: async () => ({ translations: [`ع ${text}`] }) };
};

const { VisionLanguage } = load(
    {
        document: {
            documentElement: { dataset: { language: "ur" } },
            getElementById: () => null,
            addEventListener() {}
        },
        fetch,
        AbortSignal
    },
    "language.js"
);

(async () => {

    assert.equal(VisionLanguage.englishName("بوتل"), "bottle");
    assert.equal(VisionLanguage.englishName("wallet"), "wallet");

    // Words copied from a label are never sent to be translated.
    VisionLanguage.keep(["Take 1 tablet"]);

    assert.equal(
        await VisionLanguage.translate("It says: Take 1 tablet."),
        "ع It says: Take 1 tablet."
    );
    assert.deepEqual(sent, ["It says: ⟦0⟧."]);

})().catch(error => {
    console.error(error);
    process.exit(1);
});
