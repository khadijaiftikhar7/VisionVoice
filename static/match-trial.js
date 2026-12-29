
/* ==========================================
   VISIONVOICE — MATCHING TRIAL, DEVELOPMENT ONLY

   Saves pictures of pairs on this computer, in the folder
   match-pictures, and shows how colours.js judges them.
========================================== */

(() => {

    const WIDTH = 200;

    const find = id => document.getElementById(id);

    const video = find("cameraVideo");

    const canvas = document.createElement("canvas");

    const setStatus = text => {
        find("status").textContent = text;
    };


    find("startBtn").addEventListener("click", async () => {

        try {

            video.srcObject = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 } }
            });

            find("startBtn").hidden = true;
            find("trial").hidden = false;

            setStatus(
                "Hold two items side by side. In the live app they must fill " +
                "the two squares."
            );

        } catch {

            setStatus("The camera could not start.");

        }

    });


    find("trial").addEventListener("submit", async event => {

        event.preventDefault();

        canvas.width = 640;
        canvas.height =
            Math.round(640 * video.videoHeight / video.videoWidth);

        canvas.getContext("2d")
            .drawImage(video, 0, 0, canvas.width, canvas.height);

        const response = await fetch("/match-pictures", {

            method: "POST",

            headers: { "Content-Type": "application/json" },

            body: JSON.stringify({
                image: canvas.toDataURL("image/png"),
                pair: find("pairKind").value,
                light: find("lightKind").value
            })

        });

        const result = await response.json();

        setStatus(response.ok ? `Saved as ${result.name}.` : result.error);

        await showResults();

    });


    // The same steps as the live app, for one saved picture.

    async function judge(name) {

        const image = new Image();

        image.src = `/match-pictures/${name}`;

        await image.decode();

        const width = WIDTH;
        const height = Math.round(width * image.height / image.width);

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d", { willReadFrequently: true });

        context.drawImage(image, 0, 0, width, height);

        const pixels = context.getImageData(0, 0, width, height).data;

        let light = 0;

        for (let i = 0; i < pixels.length; i += 4) {
            light += pixels[i] * 0.299 + pixels[i + 1] * 0.587 +
                pixels[i + 2] * 0.114;
        }

        light /= width * height;

        const pair =
            window.VisionColours.analysePair(pixels, width, height, false);

        if (pair.problem) {
            return { result: "no answer", gap: "", light, text: pair.problem };
        }

        const result =
            window.VisionColours.compareItems(pair.left, pair.right, light);

        return {
            result: result.result,
            gap: result.gap.toFixed(1),
            light,
            text: window.VisionColours.describeResult(
                result, pair.left, pair.right
            )
        };

    }


    async function showResults() {

        const { names } = await (await fetch("/match-pictures")).json();

        const body = find("results").tBodies[0];

        body.replaceChildren();

        const count = {
            same: { match: 0, unsure: 0, different: 0, "no answer": 0 },
            different: { match: 0, unsure: 0, different: 0, "no answer": 0 }
        };

        for (const name of names) {

            const answer = await judge(name);

            const [kind] = name.split("-");

            count[kind][answer.result]++;

            const row = body.insertRow();

            const wrong = (kind === "different" && answer.result === "match") ||
                (kind === "same" && answer.result === "different");

            [
                name, answer.result + (wrong ? " (wrong)" : ""), answer.gap,
                Math.round(answer.light), answer.text
            ].forEach(text => {
                row.insertCell().textContent = text;
            });

        }

        const describe = kind =>
            `${count[kind].match} match, ${count[kind].unsure} not sure, ` +
            `${count[kind].different} different, ` +
            `${count[kind]["no answer"]} no answer`;

        find("summary").textContent = names.length
            ? `Real pairs: ${describe("same")}. ` +
                `Different items: ${describe("different")}. ` +
                "A match between different items is the worst mistake."
            : "No pictures yet.";

    }

    showResults();

})();
